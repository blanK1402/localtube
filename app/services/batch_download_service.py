"""Queues the latest long videos or Shorts of several channels for download."""

import copy
import logging
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.channel import Channel
from app.models.video import Video, VideoFormat
from app.schemas.download import LatestDownloadChannelRead, LatestDownloadResult
from app.services import format_service, populate_service
from app.services.downloader import (
    STATUS_DELETED,
    STATUS_DOWNLOADING,
    STATUS_PAUSED,
    STATUS_QUEUED,
    STATUS_READY,
    claim_for_download,
    enqueue,
)
from app.services.populate_service import _parse_published_at
from app.services.youtube_api import VideoInfo, YouTubeApiError, YouTubeClient

logger = logging.getLogger(__name__)

Kind = Literal["all"] | VideoFormat

#: Uploads read per channel, newest first, in the first pass. Long videos and Shorts are mixed,
#: so the window must reach back far enough to find either kind.
FIRST_SCAN = 100

#: Most uploads read per channel. A channel keeps being read, with twice as many uploads each
#: time, until the wanted new videos are found, the date limit is reached, or this is read.
MAX_SCAN = 2000

#: Statuses that are not queued again.
_NOT_TO_QUEUE = (STATUS_QUEUED, STATUS_DOWNLOADING, STATUS_PAUSED, STATUS_READY, STATUS_DELETED)

#: Seconds a channel's scan is reused. Within this time a new request (say, long videos after a
#: Shorts one) reads the uploads from memory instead of asking YouTube again. Kept in memory only:
#: a restart of the API empties it.
SCAN_TTL_SECONDS = 30 * 60


@dataclass(slots=True)
class _Scan:
    """The uploads of a channel read by an earlier request, newest first."""

    uploads: list[VideoInfo]
    #: How many uploads that read asked for.
    window: int
    #: True when the channel had no more uploads than that.
    complete: bool
    read_at: float


_scans: dict[str, _Scan] = {}
_scans_lock = threading.Lock()


def _cached_uploads(channel_id: str, window: int) -> list[VideoInfo] | None:
    """The first ``window`` uploads from a recent scan that read at least that many, else None."""
    with _scans_lock:
        scan = _scans.get(channel_id)
        if scan is None or time.monotonic() - scan.read_at > SCAN_TTL_SECONDS:
            return None
        if scan.window < window and not scan.complete:
            return None
        # Copies, so the caller can change them without changing the cache.
        return [copy.copy(upload) for upload in scan.uploads[:window]]


def _remember_scan(channel_id: str, uploads: list[VideoInfo], window: int) -> None:
    """Keeps a scan for reuse, and drops the scans that have expired."""
    now = time.monotonic()
    with _scans_lock:
        for key in [key for key, scan in _scans.items() if now - scan.read_at > SCAN_TTL_SECONDS]:
            del _scans[key]
        _scans[channel_id] = _Scan(
            uploads=[copy.copy(upload) for upload in uploads],
            window=window,
            complete=len(uploads) < window,
            read_at=now,
        )


def _stored_videos(
    db: Session, video_ids: list[str]
) -> dict[str, tuple[VideoFormat | None, str | None]]:
    """Format and download status already stored for these YouTube ids."""
    rows = db.execute(
        select(Video.video_id, Video.format, Video.download_status).where(
            Video.video_id.in_(video_ids)
        )
    )
    return {video_id: (fmt, status) for video_id, fmt, status in rows.all()}


def _is_older_than(upload: VideoInfo, cutoff: datetime) -> bool:
    """True if the upload has a known publish date before ``cutoff``. Unknown dates are kept."""
    published = _parse_published_at(upload.published_at)
    if published is None:
        return False
    if published.tzinfo is None:
        published = published.replace(tzinfo=timezone.utc)
    return published < cutoff


def _find_new(
    db: Session,
    client: YouTubeClient,
    channel_id: str,
    *,
    kind: Kind,
    limit: int,
    cutoff: datetime | None,
) -> list[VideoInfo]:
    """The first ``limit`` new uploads of a channel. Reads more uploads while they are not enough.

    Stops when ``limit`` are found, the channel has no more uploads, the oldest one read is
    before ``cutoff`` (the rest are older still), or ``MAX_SCAN`` uploads have been read.
    """
    window = FIRST_SCAN
    while True:
        uploads = _cached_uploads(channel_id, window)
        if uploads is None:
            uploads = client.get_channel_uploads(channel_id, limit=window)
            _remember_scan(channel_id, uploads, window)
        stored = _stored_videos(db, [upload.video_id for upload in uploads])
        picked = _pick(uploads, kind, limit, stored, cutoff=cutoff)
        if len(picked) >= limit or len(uploads) < window or window >= MAX_SCAN:
            return picked
        if cutoff is not None and uploads and _is_older_than(uploads[-1], cutoff):
            return picked
        window *= 2


def _pick(
    uploads: list[VideoInfo],
    kind: Kind,
    limit: int,
    stored: dict[str, tuple[VideoFormat | None, str | None]],
    *,
    cutoff: datetime | None,
) -> list[VideoInfo]:
    """The first ``limit`` new uploads of the chosen kind, newest first.

    A video already queued, downloading, paused or ready is never picked again, and it does not
    count toward ``limit``: the search goes on to the next uploads until ``limit`` new ones are
    found. Uploads published before ``cutoff`` are skipped too.
    """
    picked: list[VideoInfo] = []
    for upload in uploads:
        if len(picked) >= limit:
            break
        if cutoff is not None and _is_older_than(upload, cutoff):
            continue
        stored_format, stored_status = stored.get(upload.video_id, (None, None))
        if stored_status in _NOT_TO_QUEUE:
            continue
        if kind != "all":
            fmt = stored_format or format_service.detect_format(
                upload.video_id, upload.duration_seconds, upload.format
            )
            if fmt != kind:
                continue
        picked.append(upload)
    return picked


def queue_latest_downloads(
    db: Session,
    client: YouTubeClient,
    channel_pks: list[int],
    *,
    limit: int,
    kind: Kind,
    quality: int,
    audio_only: bool = False,
    audio_kbps: int | None = None,
    max_age_days: int | None = None,
) -> LatestDownloadResult:
    """Queues the first ``limit`` videos of the kind in each channel. See ``_pick`` for the rules.

    A channel that fails is reported and the others still run. A video already queued or
    downloaded is not queued again.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(days=max_age_days) if max_age_days else None
    stored_channels = {
        channel.id: channel
        for channel in db.scalars(select(Channel).where(Channel.id.in_(channel_pks)))
    }

    results: list[LatestDownloadChannelRead] = []
    to_queue: list[int] = []
    for channel_pk in dict.fromkeys(channel_pks):
        channel = stored_channels.get(channel_pk)
        if channel is None:
            results.append(
                LatestDownloadChannelRead(channel_id=channel_pk, name="", error="Channel not found")
            )
            continue

        name = channel.name
        try:
            picked = _find_new(
                db, client, channel.channel_id, kind=kind, limit=limit, cutoff=cutoff
            )
        except YouTubeApiError as exc:
            db.rollback()
            logger.warning("Could not read the uploads of channel %s: %s", channel_pk, exc)
            results.append(
                LatestDownloadChannelRead(channel_id=channel_pk, name=name, error=str(exc))
            )
            continue

        videos = populate_service.store_uploads(db, channel, picked)

        queued = 0
        for video in videos:
            if not video.url:
                continue
            if claim_for_download(db, video, keep=_NOT_TO_QUEUE):
                to_queue.append(video.id)
                queued += 1
        results.append(
            LatestDownloadChannelRead(channel_id=channel_pk, name=name, queued=queued)
        )

    enqueue(db, to_queue, quality=quality, audio_only=audio_only, audio_kbps=audio_kbps)
    logger.info("Queued %d latest downloads from %d channels", len(to_queue), len(channel_pks))
    return LatestDownloadResult(queued=len(to_queue), channels=results)
