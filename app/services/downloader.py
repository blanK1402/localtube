"""Video downloads with yt-dlp.

A download reads the metadata, stores the record as ``downloading`` and runs in a background
thread. Only single-file formats are used, so the file is never merged at the end and can be
played while it is still downloading.
"""

import logging
import random
import re
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, Final, cast

from sqlalchemy import select
from sqlalchemy.orm import Session
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadCancelled, DownloadError

from app.core.database import SessionLocal
from app.models.channel import Channel
from app.models.video import DownloadStatus, Video, VideoFormat
from app.services import (
    asset_service,
    download_location,
    download_options,
    download_progress as progress,
    populate_service,
    rate_service,
    ytdlp_options as options,
)
from app.services.download_progress import get_progress
from app.services.files import remove_file
from app.services.youtube_api import YouTubeClient
from app.services.ytdlp_options import DOWNLOAD_QUALITIES, MAX_QUALITY

if TYPE_CHECKING:
    # Type-only: the yt-dlp stubs define them, they do not exist at runtime.
    from yt_dlp import _Params
    from yt_dlp.extractor.common import _InfoDict

logger = logging.getLogger(__name__)

__all__ = [
    "MAX_QUALITY",
    "AlreadyDownloadedError",
    "DownloadCheck",
    "check_download",
    "get_progress",
    "start_download",
]

STATUS_QUEUED: Final = "queued"
STATUS_DOWNLOADING: Final = "downloading"
STATUS_PAUSED: Final = "paused"
STATUS_READY: Final = "ready"
STATUS_FAILED: Final = "failed"
#: Downloaded before, file removed. The row stays, so the video is never downloaded again.
STATUS_DELETED: Final = "deleted"

#: Weight of a queued video whose rate is 0, so it still gets its turn, rarely.
MIN_QUEUE_WEIGHT = 0.01

#: Quality, audio-only setting and audio bitrate of each download, kept until it is ready.
_options: dict[int, tuple[int, bool, int | None]] = {}
#: Videos whose download thread is running now.
_running: set[int] = set()
#: Running videos asked to pause; their thread stops at its next progress report.
_pause_requested: set[int] = set()
#: Running videos stopped to start again, so a new speed limit applies to them: when their thread
#: ends as paused, they go back to the queue instead.
_restart_requested: set[int] = set()
#: Running videos to remove from the queue: their partial file is deleted when their thread ends.
_clear_requested: set[int] = set()
#: Guards the queue: which videos run, and every change of their status.
_queue_lock = threading.RLock()

#: Latest uploads stored for a channel when one of its videos is downloaded for the first time.
CHANNEL_LATEST_UPLOADS = 10


@dataclass(frozen=True)
class DownloadCheck:
    """What is known about a video before it is downloaded."""

    #: Heights, up to ``MAX_QUALITY``, that can be downloaded as one file.
    qualities: list[int]
    #: Status of the stored record, or ``None`` when it has none.
    status: str | None


#: Statuses that mean the video has its file or its place in the queue, so no YouTube request is needed.

class AlreadyDownloadedError(Exception):
    """The video was downloaded before, so it is not downloaded again, even if its file was removed."""

    def __init__(self, video_id: str) -> None:
        super().__init__(f"Video {video_id} was already downloaded")
        self.video_id = video_id


_YOUTUBE_ID = re.compile(
    r"(?:youtube\.com/(?:watch\?(?:.*&)?v=|shorts/|embed/|live/|v/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)


def youtube_id_of(url: str) -> str | None:
    """YouTube id in a video URL, or ``None``."""
    match = _YOUTUBE_ID.search(url)
    return match.group(1) if match else None


def check_download(url: str, db: Session) -> DownloadCheck:
    """The qualities offered for a video, and whether it is already stored.

    The qualities are the fixed list of ``DOWNLOAD_QUALITIES``: no lookup on YouTube is needed to
    offer them, so this is only a database read. Raises ``DownloadError`` for a URL that is not a
    YouTube video.
    """
    video_id = youtube_id_of(url)
    if video_id is None:
        raise DownloadError("Not a YouTube video URL")
    stored = db.execute(select(Video).where(Video.video_id == video_id)).scalar_one_or_none()
    return DownloadCheck(
        qualities=list(DOWNLOAD_QUALITIES),
        status=stored.download_status if stored is not None else None,
    )


def start_download(
    url: str,
    db: Session,
    *,
    quality: int = MAX_QUALITY,
    audio_only: bool = False,
) -> Video:
    """Stores the video and queues its download. A video already downloading or ready is returned as it is.

    Raises ``DownloadError`` when the metadata cannot be read, and ``AlreadyDownloadedError`` when
    the video was downloaded before and its file was removed.
    """
    info = _fetch_metadata(url)
    stored = db.execute(
        select(Video).where(Video.video_id == (info.get("id") or ""))
    ).scalar_one_or_none()
    if stored is not None and stored.download_status == STATUS_DELETED:
        raise AlreadyDownloadedError(stored.video_id)
    channel = _get_or_create_channel(db, info)
    video, is_new = _store_video(db, info, url, channel)
    db.commit()

    if not claim_for_download(db, video, keep=(STATUS_QUEUED, STATUS_DOWNLOADING, STATUS_READY)):
        return video

    if is_new and channel is not None:
        _start_channel_population(channel.id)

    logger.info("Queued download of %s at %sp", video.url, quality)
    enqueue(db, [video.id], quality=quality, audio_only=audio_only)
    return video


def claim_for_download(db: Session, video: Video, *, keep: tuple[str, ...]) -> bool:
    """Marks the video as queued, unless its status is in ``keep``. Returns ``True`` if it was queued.

    The status is read again under the queue lock, so two requests cannot both queue the video.
    """
    with _queue_lock:
        db.refresh(video)
        if video.download_status in keep:
            return False
        video.download_status = STATUS_QUEUED
        video.location = None
        db.commit()
        return True


def _fetch_metadata(url: str) -> "_InfoDict":
    metadata_options = options.common_options() | {"skip_download": True}
    with YoutubeDL(cast("_Params", metadata_options)) as ydl:
        return cast("_InfoDict", ydl.extract_info(url, download=False))


def _store_video(
    db: Session,
    info: "_InfoDict",
    url: str,
    channel: Channel | None,
) -> tuple[Video, bool]:
    """Finds or creates the video record and refreshes it. Returns the record and whether it is new."""
    video_id = info.get("id") or ""
    video = db.execute(select(Video).where(Video.video_id == video_id)).scalar_one_or_none()
    is_new = video is None
    if video is None:
        video = Video(
            video_id=video_id,
            title=info.get("title") or "no_title",
            url=info.get("webpage_url") or url,
        )
        db.add(video)

    video.title = info.get("title") or video.title
    video.duration = info.get("duration") or 0
    video.channel_id = channel.id if channel else None
    return video, is_new



def _get_or_create_channel(db: Session, info: "_InfoDict") -> Channel | None:
    """Finds the channel of a video, creating it when it is not known yet."""
    channel_id = info.get("channel_id") or info.get("uploader_id")
    name = info.get("uploader") or info.get("channel")
    if not channel_id or not name:
        return None

    channel = db.execute(
        select(Channel).where(Channel.channel_id == channel_id)
    ).scalar_one_or_none()

    if channel is None:
        channel = Channel(
            channel_id=channel_id,
            name=name,
            url=info.get("channel_url") or info.get("uploader_url"),
        )
        db.add(channel)
        db.flush()
    else:
        channel.name = name

    return channel


def _start_channel_population(channel_pk: int) -> None:
    threading.Thread(
        target=_populate_channel,
        args=(channel_pk,),
        name=f"populate-channel-{channel_pk}",
        daemon=True,
    ).start()


def _populate_channel(channel_pk: int) -> None:
    """Refreshes a channel and stores its latest uploads. Runs in a background thread.

    Failures are logged and do not affect the download.
    """
    db = SessionLocal()
    try:
        channel = db.get(Channel, channel_pk)
        if channel is None:
            return

        client = YouTubeClient()
        populate_service.refresh_channels(db, client, channel_ids=[channel.channel_id])
        populate_service.populate_latest_uploads(
            db, client, channel, limit=CHANNEL_LATEST_UPLOADS
        )
        asset_service.ensure_avatar(channel.channel_id, channel.channel_avatar)
        asset_service.ensure_banner(channel.channel_id, channel.channel_banner)
    except Exception:
        logger.exception("Could not populate channel %s", channel_pk)
        db.rollback()
    finally:
        db.close()


def enqueue(
    db: Session,
    video_pks: list[int],
    *,
    quality: int,
    audio_only: bool = False,
    audio_kbps: int | None = None,
) -> None:
    """Puts videos in the queue and starts the ones with a free slot. They must be marked ``queued``.

    ``audio_kbps`` is the audio bitrate for audio-only downloads; ``None`` keeps the best.
    """
    with _queue_lock:
        for video_pk in video_pks:
            _options[video_pk] = (quality, audio_only, audio_kbps)
        _start_next(db)


def pause_download(db: Session, video: Video) -> bool:
    """Pauses a queued or downloading video. Its partial file is kept. ``False`` if it is neither."""
    with _queue_lock:
        changed = _pause_locked(video)
        db.commit()
        return changed


def pause_all(db: Session) -> int:
    """Pauses every queued or downloading video. Returns how many were affected."""
    with _queue_lock:
        videos = db.scalars(
            select(Video).where(Video.download_status.in_([STATUS_QUEUED, STATUS_DOWNLOADING]))
        ).all()
        for video in videos:
            _pause_locked(video)
        db.commit()
        return len(videos)


def is_busy() -> bool:
    """True while a download thread is still running, even one that was asked to stop."""
    with _queue_lock:
        return bool(_running)


def recover_interrupted(db: Session) -> int:
    """At startup: videos a stopped run left as ``downloading`` go back to the queue, and it starts.

    No thread runs yet, so nothing is downloading for real. Their partial files are kept: the
    download continues them. Returns how many videos went back to the queue.
    """
    with _queue_lock:
        videos = db.scalars(select(Video).where(Video.download_status == STATUS_DOWNLOADING)).all()
        for video in videos:
            video.download_status = STATUS_QUEUED
        db.commit()
        _start_next(db)
        return len(videos)


def clear_queue(db: Session, video_ids: list[int] | None = None) -> int:
    """Removes queued, downloading or paused videos from the queue, and deletes their partial files.

    Only the given videos, or every one when `video_ids` is None.

    A running download is stopped first and removed when its thread ends. Returns how many were removed.
    """
    with _queue_lock:
        query = select(Video).where(
            Video.download_status.in_([STATUS_QUEUED, STATUS_DOWNLOADING, STATUS_PAUSED])
        )
        if video_ids is not None:
            query = query.where(Video.id.in_(video_ids))
        videos = db.scalars(query).all()
        for video in videos:
            if video.id in _running:
                _clear_requested.add(video.id)
                _pause_requested.add(video.id)
                continue
            _remove_partial_file(video.location)
            video.download_status = None
            video.location = None
        db.commit()
        return len(videos)


def _remove_partial_file(location: str | None) -> None:
    """Deletes the file of an unfinished download and its ``.part`` file, if they exist."""
    if not location:
        return
    for path in (Path(location), Path(f"{location}.part")):
        remove_file(path)


def resume_download(db: Session, video: Video) -> bool:
    """Queues a paused video again. It continues from its partial file. ``False`` if it is not paused."""
    return _requeue(db, [video], from_statuses=(STATUS_PAUSED,)) == 1


def retry_download(db: Session, video: Video) -> bool:
    """Queues a failed video again. ``False`` if it did not fail."""
    return _requeue(db, [video], from_statuses=(STATUS_FAILED,)) == 1


def resume_all(db: Session) -> int:
    """Queues every paused video. Returns how many were queued."""
    videos = db.scalars(select(Video).where(Video.download_status == STATUS_PAUSED)).all()
    return _requeue(db, list(videos), from_statuses=(STATUS_PAUSED,))


def retry_all(db: Session) -> int:
    """Queues every failed video again. Returns how many were queued."""
    videos = db.scalars(select(Video).where(Video.download_status == STATUS_FAILED)).all()
    return _requeue(db, list(videos), from_statuses=(STATUS_FAILED,))


def discard_failed(db: Session, video_ids: list[int]) -> int:
    """Takes the selected failed videos out of the downloads: their partial files are deleted and they
    become stored videos that were never downloaded again. Other statuses are left as they are.

    Returns how many were discarded.
    """
    with _queue_lock:
        videos = db.scalars(
            select(Video).where(Video.id.in_(video_ids), Video.download_status == STATUS_FAILED)
        ).all()
        for video in videos:
            _remove_partial_file(video.location)
            video.download_status = None
            video.location = None
        db.commit()
        return len(videos)


def stop_for_removal(video_pks: list[int]) -> None:
    """Takes these videos out of the queue before their rows are deleted. A running download is
    stopped, and its thread ends without writing to the row. The caller deletes the files and commits."""
    with _queue_lock:
        for video_pk in video_pks:
            _options.pop(video_pk, None)
            if video_pk in _running:
                _clear_requested.add(video_pk)
                _pause_requested.add(video_pk)


def _pause_locked(video: Video) -> bool:
    """Pauses one video. The caller holds the lock and commits."""
    if video.download_status == STATUS_QUEUED:
        video.download_status = STATUS_PAUSED
        return True
    if video.download_status == STATUS_DOWNLOADING:
        if video.id in _running:
            # The thread stops at its next progress report and marks the video as paused.
            _pause_requested.add(video.id)
            # A pause by the user wins over a restart that was waiting.
            _restart_requested.discard(video.id)
        else:
            # Left as downloading by a previous run of the process: no thread to stop.
            video.download_status = STATUS_PAUSED
        return True
    return False


def _requeue(db: Session, videos: list[Video], *, from_statuses: tuple[str, ...]) -> int:
    """Marks the videos in the given statuses as queued and starts the free slots."""
    with _queue_lock:
        count = 0
        for video in videos:
            if video.download_status in from_statuses:
                video.download_status = STATUS_QUEUED
                count += 1
        db.commit()
        _start_next(db)
        return count


def _pick_queued(db: Session) -> Video | None:
    """Next queued video: a weighted random pick, weighted by the rate of its channel."""
    queued = db.scalars(
        select(Video).where(
            Video.download_status == STATUS_QUEUED,
            Video.id.not_in(list(_running)),
        )
    ).all()
    if not queued:
        return None
    rates = {kind: rate_service.average_channel_rates(db, kind) for kind in VideoFormat}
    return min(
        queued,
        key=lambda video: random.expovariate(_queue_weight(video, rates)),
    )


def _queue_weight(video: Video, rates: dict[VideoFormat, dict[int, float]]) -> float:
    """Weight of a queued video: its channel's average rate for its format, the expected rate when it has none."""
    if video.channel_id is None:
        return MIN_QUEUE_WEIGHT
    kind = VideoFormat(video.format) if video.format else VideoFormat.VIDEO
    rate = rates[kind].get(video.channel_id, rate_service.expected_channel_rate(kind))
    return max(rate, MIN_QUEUE_WEIGHT)


def _start_next(db: Session) -> None:
    """Starts queued videos while there are free slots, picked by weight. The caller holds the lock.

    The slots are the workers of the settings: fewer workers than running downloads does not stop
    any, it only keeps the next ones waiting until enough have ended."""
    while len(_running) < download_options.workers():
        video = _pick_queued(db)
        if video is None:
            return
        video.download_status = STATUS_DOWNLOADING
        db.commit()

        quality, audio_only, audio_kbps = _options.get(video.id, (MAX_QUALITY, False, None))
        _running.add(video.id)
        threading.Thread(
            target=_run_download,
            args=(video.id, video.url, quality, audio_only, audio_kbps),
            name=f"download-{video.video_id}",
            daemon=True,
        ).start()


def restart_running() -> int:
    """Stops the running downloads and queues them again, from their partial files, so a new speed
    limit applies to them. yt-dlp measures the speed from the start of the download: lowering the
    limit on a running one would stall it until its average fell under the new limit. Returns how
    many were restarted."""
    with _queue_lock:
        pks = [pk for pk in _running if pk not in _pause_requested]
        for pk in pks:
            _pause_requested.add(pk)
            _restart_requested.add(pk)
        return len(pks)


def fill_free_slots() -> None:
    """Starts the queued videos that fit now, after the number of workers was raised."""
    with _queue_lock, SessionLocal() as db:
        _start_next(db)


def _finish(video_pk: int, status: DownloadStatus) -> None:
    """Records how a download ended and starts the next queued video. Runs in its thread."""
    with _queue_lock:
        _running.discard(video_pk)
        _pause_requested.discard(video_pk)
        if video_pk in _restart_requested:
            _restart_requested.discard(video_pk)
            if status == STATUS_PAUSED:
                status = STATUS_QUEUED
        # A download that finished before the removal took effect keeps its complete file.
        clearing = video_pk in _clear_requested and status != STATUS_READY
        _clear_requested.discard(video_pk)
        if status == STATUS_READY:
            _options.pop(video_pk, None)
        db = SessionLocal()
        try:
            video = db.get(Video, video_pk)
            if video is not None:
                if clearing:
                    _remove_partial_file(video.location)
                    video.download_status = None
                    video.location = None
                else:
                    video.download_status = status
                db.commit()
            _start_next(db)
        finally:
            db.close()


def _progress_hook(
    db: Session,
    video_pk: int,
    record: Video,
) -> Callable[[dict[str, Any]], None]:
    """yt-dlp hook: records the progress, and saves the file's location once it is known."""
    location_saved = False

    def on_progress(event: dict[str, Any]) -> None:
        nonlocal location_saved
        if event.get("status") == "downloading":
            if video_pk in _pause_requested:
                # yt-dlp keeps the partial file, so the download can resume from it.
                raise DownloadCancelled("Paused by the user")
            progress.record_progress(video_pk, event)
        if location_saved or event.get("status") != "downloading" or not event.get("filename"):
            return
        record.location = str(event["filename"])
        db.commit()
        location_saved = True

    return on_progress


def _run_download(
    video_pk: int, url: str, quality: int, audio_only: bool, audio_kbps: int | None
) -> None:
    """Downloads the file of a video and updates its record. Runs in a background thread."""
    db = SessionLocal()
    status = STATUS_FAILED
    try:
        video = db.get(Video, video_pk)
        if video is None:
            return

        asset_service.ensure_thumbnail(video.video_id)
        quality_options = options.download_options(
            download_location.ensure_dir(),
            quality=quality,
            audio_only=audio_only,
            audio_kbps=audio_kbps,
            progress_hook=_progress_hook(db, video_pk, video),
        )

        with YoutubeDL(cast("_Params", quality_options)) as ydl:
            info = ydl.extract_info(url, download=True)

        video.location = str(info.get("filepath")) if info.get("filepath") else video.location
        db.commit()
        status = STATUS_READY
        logger.info("Download completed: %s", video.location or video.url)
    except DownloadCancelled:
        db.rollback()
        logger.info("Download paused: %s", url)
        status = STATUS_PAUSED
    except Exception:
        logger.exception("Download failed for %s", url)
        db.rollback()
    finally:
        progress.clear_progress(video_pk)
        db.close()
        _finish(video_pk, status)
