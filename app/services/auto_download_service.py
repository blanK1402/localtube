"""Auto download: the server watches the channels of the download lists marked for it and queues
what they upload.

Every ``interval`` minutes a thread reads the RSS feed of each of those channels
(``youtube.com/feeds/videos.xml``: free, no API key, no quota; it lists the latest 15 uploads). An
upload is queued when it was published after the list's auto download was turned on, is of the kind
the list takes, and was never queued or downloaded before. With a YouTube API key the new uploads
get their duration, category and tags from the API (one unit per 50 videos); without one they are
stored with what the feed gives.

When there is no internet the look fails quietly and the next one tries again. The last look is kept
in memory only: a restart of the API forgets it.
"""

import logging
import threading
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.channel import Channel
from app.models.download_list import DownloadList
from app.models.video import Video, VideoFormat
from app.schemas.download_list import AutoDownloadChannelResult, AutoDownloadRun, AutoDownloadStatus
from app.services import app_settings, download_options, populate_service
from app.services.downloader import (
    STATUS_DELETED,
    STATUS_DOWNLOADING,
    STATUS_PAUSED,
    STATUS_QUEUED,
    STATUS_READY,
    claim_for_download,
    enqueue,
)
from app.services.youtube_api import VideoInfo, YouTubeApiError, YouTubeClient

logger = logging.getLogger(__name__)

INTERVAL_KEY = "autodownload.interval_minutes"
DEFAULT_INTERVAL_MINUTES = 30
#: The first look after the API starts, so a restart does not wait a whole interval.
FIRST_RUN_DELAY_SECONDS = 60
FEED_URL = "https://www.youtube.com/feeds/videos.xml"
FEED_TIMEOUT_SECONDS = 15.0

_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "media": "http://search.yahoo.com/mrss/",
}
#: Statuses that are never queued again.
_KEEP = (STATUS_QUEUED, STATUS_DOWNLOADING, STATUS_PAUSED, STATUS_READY, STATUS_DELETED)


class AlreadyRunningError(Exception):
    """A look is running already."""


@dataclass(slots=True)
class _Watch:
    """What the auto lists ask of one channel. A channel in several lists takes the sum of them."""

    channel: Channel
    kinds: set[str] = field(default_factory=set)
    since: datetime | None = None
    quality: int | None = None


_run_lock = threading.Lock()
_last_run: AutoDownloadRun | None = None
_next_run_at: datetime | None = None
_wake = threading.Event()
_stop = threading.Event()
_thread: threading.Thread | None = None


def interval_minutes() -> int:
    return max(5, app_settings.get_int(INTERVAL_KEY, DEFAULT_INTERVAL_MINUTES))


def set_interval_minutes(minutes: int) -> None:
    app_settings.put(INTERVAL_KEY, str(minutes))
    # The waiting thread starts a new wait with the new interval.
    _wake.set()


def _watches(db: Session) -> list[_Watch]:
    lists = db.scalars(select(DownloadList).where(DownloadList.auto_download.is_(True))).all()
    watches: dict[int, _Watch] = {}
    for download_list in lists:
        for channel in download_list.channels:
            watch = watches.setdefault(channel.id, _Watch(channel=channel))
            watch.kinds.add(download_list.auto_kind)
            if download_list.auto_since and (watch.since is None or download_list.auto_since < watch.since):
                watch.since = download_list.auto_since
            quality = download_list.auto_quality or download_options.default_quality()
            watch.quality = max(watch.quality or 0, quality)
    return list(watches.values())


def _wants(watch: _Watch, fmt: VideoFormat | None) -> bool:
    if "all" in watch.kinds:
        return True
    # A format that could not be told is taken as a long video. A row read from the database has it as
    # plain text, not as a VideoFormat: compared as text, both work.
    return str(fmt or VideoFormat.VIDEO) in watch.kinds


def read_feed(channel_id: str) -> list[VideoInfo]:
    """The latest uploads of a channel from its RSS feed, newest first. Raises ``httpx.HTTPError``."""
    response = httpx.get(FEED_URL, params={"channel_id": channel_id}, timeout=FEED_TIMEOUT_SECONDS)
    response.raise_for_status()
    root = ET.fromstring(response.content)
    uploads: list[VideoInfo] = []
    for entry in root.findall("atom:entry", _NS):
        video_id = entry.findtext("yt:videoId", default="", namespaces=_NS)
        if not video_id:
            continue
        link = entry.find("atom:link[@rel='alternate']", _NS)
        href = link.get("href", "") if link is not None else ""
        thumbnail = entry.find("media:group/media:thumbnail", _NS)
        uploads.append(
            VideoInfo(
                video_id=video_id,
                title=entry.findtext("atom:title", default=video_id, namespaces=_NS),
                url=f"https://www.youtube.com/watch?v={video_id}",
                channel_id=channel_id,
                published_at=entry.findtext("atom:published", default=None, namespaces=_NS),
                thumbnail_url=thumbnail.get("url") if thumbnail is not None else None,
                # The feed links a Short to its /shorts/ page, and every other upload to its watch page.
                format=VideoFormat.SHORT if "/shorts/" in href else VideoFormat.VIDEO,
            )
        )
    return uploads


def _published(upload: VideoInfo) -> datetime | None:
    parsed = populate_service._parse_published_at(upload.published_at)
    if parsed is not None and parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _new_uploads(db: Session, watch: _Watch, uploads: list[VideoInfo]) -> list[VideoInfo]:
    """The uploads published after the list was marked that were never queued or downloaded."""
    if watch.since is not None:
        uploads = [u for u in uploads if (published := _published(u)) is None or published > watch.since]
    if not uploads:
        return []
    stored = dict(
        db.execute(
            select(Video.video_id, Video.download_status).where(Video.video_id.in_([u.video_id for u in uploads]))
        ).all()
    )
    return [u for u in uploads if stored.get(u.video_id) not in _KEEP]


def _check_channel(db: Session, client: YouTubeClient | None, watch: _Watch) -> tuple[int, list[int]]:
    """Queues the new uploads of one channel. Returns how many, and their video ids (database)."""
    fresh = _new_uploads(db, watch, read_feed(watch.channel.channel_id))
    if not fresh:
        return 0, []
    if client is not None:
        try:
            client.fill_details(fresh)
        except YouTubeApiError as exc:
            logger.warning("No details for the new uploads of %s: %s", watch.channel.name, exc)
    videos = populate_service.store_uploads(db, watch.channel, fresh)
    queued: list[int] = []
    for video in videos:
        if _wants(watch, video.format) and claim_for_download(db, video, keep=_KEEP):
            queued.append(video.id)
    return len(queued), queued


def run_once() -> AutoDownloadRun:
    """Looks at every channel of the auto lists once. Raises ``AlreadyRunningError`` if a look is running."""
    global _last_run
    if not _run_lock.acquire(blocking=False):
        raise AlreadyRunningError
    try:
        started = datetime.now(timezone.utc)
        details: list[AutoDownloadChannelResult] = []
        total = 0
        errors = 0
        with SessionLocal() as db:
            watches = _watches(db)
            client = YouTubeClient() if settings.youtube_api_key else None
            for watch in watches:
                try:
                    count, video_pks = _check_channel(db, client, watch)
                except (httpx.HTTPError, ET.ParseError) as exc:
                    db.rollback()
                    errors += 1
                    details.append(
                        AutoDownloadChannelResult(channel_id=watch.channel.id, name=watch.channel.name, error=str(exc))
                    )
                    continue
                if count:
                    enqueue(db, video_pks, quality=watch.quality or download_options.default_quality())
                    total += count
                    details.append(
                        AutoDownloadChannelResult(channel_id=watch.channel.id, name=watch.channel.name, queued=count)
                    )
        if watches and errors == len(watches):
            logger.warning("Auto download: no channel could be read (no internet?)")
        elif total:
            logger.info("Auto download: %d new upload(s) queued from %d channel(s)", total, len(watches))
        _last_run = AutoDownloadRun(
            started_at=started,
            finished_at=datetime.now(timezone.utc),
            channels=len(watches),
            queued=total,
            errors=errors,
            details=details,
        )
        return _last_run
    finally:
        _run_lock.release()


def status() -> AutoDownloadStatus:
    with SessionLocal() as db:
        lists = db.scalars(select(DownloadList).where(DownloadList.auto_download.is_(True))).all()
        channels = {channel.id for download_list in lists for channel in download_list.channels}
    return AutoDownloadStatus(
        interval_minutes=interval_minutes(),
        lists=len(lists),
        channels=len(channels),
        running=_run_lock.locked(),
        next_run_at=_next_run_at,
        last_run=_last_run,
    )


def _loop() -> None:
    global _next_run_at
    delay = float(FIRST_RUN_DELAY_SECONDS)
    while not _stop.is_set():
        _next_run_at = datetime.now(timezone.utc) + timedelta(seconds=delay)
        if _wake.wait(delay):
            # The interval changed: wait again with the new one.
            _wake.clear()
            delay = interval_minutes() * 60.0
            continue
        if _stop.is_set():
            break
        try:
            run_once()
        except AlreadyRunningError:
            pass
        except Exception:
            logger.exception("Auto download: the look failed")
        delay = interval_minutes() * 60.0


def start_watcher() -> None:
    """Starts the thread that looks for new uploads. Called once, when the API starts."""
    global _thread
    if _thread is not None:
        return
    _stop.clear()
    _thread = threading.Thread(target=_loop, name="auto-download", daemon=True)
    _thread.start()


def stop_watcher() -> None:
    global _thread
    _stop.set()
    _wake.set()
    _thread = None
