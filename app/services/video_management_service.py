"""Management of the stored videos, apart from the downloads.

A stored video is a row of ``videos``. One that was never downloaded only exists because a channel
listed it. One that was downloaded and then deleted keeps its row, marked ``deleted``, so it is never
downloaded again. Deleting a stored video that was never downloaded removes its row and thumbnail, and
its reactions and watch records too (cascade), whether or not the user has touched it.
"""

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from sqlalchemy import exists, func, or_, select
from sqlalchemy.orm import Session
from subs_kit import cache as track_cache

from app.models.channel import Channel
from app.models.video import Video, not_deleted
from app.models.video_reaction import VideoReaction
from app.models.watched_video import WatchedVideo
from app.services import asset_service, download_location
from app.services.files import remove_file

logger = logging.getLogger(__name__)

ManagedStatus = Literal["all", "downloaded", "stored", "in_progress"]
ManagedFormat = Literal["all", "video", "short"]
ManagedWatched = Literal["all", "yes", "no"]
ManagedSort = Literal["title", "channel", "duration", "published"]


class NotDownloadedError(Exception):
    """The video was not downloaded, so it has no file to delete."""


def _has_history():
    return or_(
        exists().where(VideoReaction.video_id == Video.id),
        exists().where(WatchedVideo.video_id == Video.id),
    )


def _watched():
    """A watch record exists for the video, whoever watched it: it was opened for playback."""
    return exists().where(WatchedVideo.video_id == Video.id)


def _deletable(download_status: str | None) -> bool:
    """The one rule for deleting: a downloaded video, or a stored one that was never downloaded.

    A stored one may have reactions or watch records; deleting it removes them too (ON DELETE CASCADE).
    """
    return download_status in ("ready", None)


def _remove_video(db: Session, video: Video) -> Path | None:
    """Applies the deletion to a row of the session. Returns the file to remove afterwards, if any.

    A downloaded video keeps its row, marked ``deleted``. Any other video loses its row and thumbnail.
    """
    if video.download_status == "ready":
        path = Path(video.location) if video.location else None
        # The copies go with the file: while it still exists, they are found.
        track_cache.forget(download_location.track_cache_dir(), [path])
        video.download_status = "deleted"
        video.location = None
        return path
    thumbnail = asset_service.thumbnail_path(video.video_id)
    db.delete(video)
    return thumbnail


def _commit_then_remove(db: Session, paths: list[Path]) -> None:
    """Commits the rows first, so a failed commit never leaves files removed behind."""
    db.commit()
    for path in paths:
        remove_file(path)


def not_downloaded_count(db: Session) -> int:
    """How many stored videos were never downloaded. All of them can be deleted, history or not."""
    return db.scalar(select(func.count()).select_from(Video).where(Video.download_status.is_(None))) or 0


def delete_not_downloaded(db: Session, *, video_ids: list[str] | None = None) -> int:
    """Deletes the stored videos that were never downloaded, with their thumbnails and their reactions and watch records.

    ``video_ids`` limits the deletion to these YouTube ids. Returns how many were deleted.
    """
    criteria = [Video.download_status.is_(None)]
    if video_ids is not None:
        criteria.append(Video.video_id.in_(video_ids))
    videos = db.scalars(select(Video).where(*criteria)).all()
    paths = [_remove_video(db, video) for video in videos]
    _commit_then_remove(db, [path for path in paths if path is not None])
    logger.info("Deleted %d stored videos that were never downloaded", len(videos))
    return len(videos)


def delete_download_file(db: Session, video: Video) -> None:
    """Deletes the file of a downloaded video. Its row is kept, marked ``deleted``.

    Raises ``NotDownloadedError`` when the video is not downloaded.
    """
    if video.download_status != "ready":
        raise NotDownloadedError(f"Video {video.video_id} is not downloaded")
    path = _remove_video(db, video)
    _commit_then_remove(db, [path] if path is not None else [])


def file_size(video: Video) -> int | None:
    """Size in bytes of the file of a downloaded video, or None when it has no file on disk."""
    if video.download_status != "ready" or not video.location:
        return None
    try:
        return Path(video.location).stat().st_size
    except OSError:
        return None


@dataclass(frozen=True)
class ManagementSummary:
    """How many stored videos there are in each state, and the space the downloaded ones take."""

    total: int
    #: Downloaded, with a file on disk.
    downloaded: int
    #: Never downloaded: only a channel listed them.
    stored: int
    #: Queued, downloading, paused or failed.
    in_progress: int
    #: Bytes on disk of the downloaded videos.
    downloaded_bytes: int
    #: Never downloaded: the cleanup deletes them.
    cleanup_deletable: int
    #: Stored videos with a watch record.
    watched: int
    #: Stored videos without a watch record.
    unwatched: int


def summary(db: Session) -> ManagementSummary:
    """Counts by state of every stored video, and the disk space of the downloaded ones."""
    rows = db.execute(
        select(Video.download_status, func.count()).where(not_deleted()).group_by(Video.download_status)
    ).all()
    by_status = {status: count for status, count in rows}
    locations = db.scalars(
        select(Video.location).where(Video.download_status == "ready", Video.location.is_not(None))
    ).all()
    downloaded_bytes = 0
    for location in locations:
        if location is None:
            continue
        try:
            downloaded_bytes += Path(location).stat().st_size
        except OSError:
            continue
    watched = db.scalar(select(func.count()).select_from(Video).where(_watched(), not_deleted())) or 0
    downloaded = by_status.get("ready", 0)
    stored = by_status.get(None, 0)
    total = sum(by_status.values())
    return ManagementSummary(
        total=total,
        downloaded=downloaded,
        stored=stored,
        in_progress=total - downloaded - stored,
        downloaded_bytes=downloaded_bytes,
        cleanup_deletable=not_downloaded_count(db),
        watched=watched,
        unwatched=total - watched,
    )


@dataclass(frozen=True)
class ManagedVideo:
    """A stored video, as the management list shows it."""

    video: Video
    channel_title: str | None
    #: YouTube id of the channel, for its avatar and link.
    channel_id: str | None
    has_history: bool

    @property
    def deletable(self) -> bool:
        return _deletable(self.video.download_status)

    @property
    def file_size(self) -> int | None:
        return file_size(self.video)


def list_managed_videos(
    db: Session,
    *,
    status: ManagedStatus = "all",
    format: ManagedFormat = "all",
    watched: ManagedWatched = "all",
    q: str | None = None,
    sort: ManagedSort = "title",
    descending: bool = False,
) -> list[ManagedVideo]:
    """Stored videos, downloaded and never downloaded, filtered and sorted.

    ``status``: ``downloaded`` is ready, ``stored`` was never downloaded, ``in_progress`` is queued,
    downloading, paused or failed. Deleted videos are never listed.
    ``watched``: whether a watch record points to the video (it was played).
    """
    stmt = (
        select(Video, Channel.name, Channel.channel_id, _has_history())
        .outerjoin(Channel, Channel.id == Video.channel_id)
        .where(not_deleted())
    )
    if status == "downloaded":
        stmt = stmt.where(Video.download_status == "ready")
    elif status == "stored":
        stmt = stmt.where(Video.download_status.is_(None))
    elif status == "in_progress":
        stmt = stmt.where(Video.download_status.in_(["queued", "downloading", "paused", "failed"]))
    if format != "all":
        stmt = stmt.where(Video.format == format)
    if watched == "yes":
        stmt = stmt.where(_watched())
    elif watched == "no":
        stmt = stmt.where(~_watched())
    if q:
        stmt = stmt.where(
            or_(Video.title.icontains(q, autoescape=True), Channel.name.icontains(q, autoescape=True))
        )

    columns = {
        "title": Video.title,
        "channel": Channel.name,
        "duration": Video.duration,
        "published": Video.published_at,
    }
    column = columns[sort]
    order = column.desc() if descending else column.asc()
    stmt = stmt.order_by(order.nulls_last(), Video.id)

    return [
        ManagedVideo(video=video, channel_title=channel_title, channel_id=channel_id, has_history=has_history)
        for video, channel_title, channel_id, has_history in db.execute(stmt).all()
    ]


@dataclass(frozen=True)
class DeleteSelectedResult:
    #: Downloaded videos whose file was removed. Their rows stay, marked deleted.
    deleted_files: int
    #: Never-downloaded videos without history that were deleted with their thumbnails.
    deleted_rows: int
    #: Selected videos that the rules do not allow to delete: queued, paused, failed, or deleted already.
    skipped: int


def delete_selected(db: Session, video_pks: list[int]) -> DeleteSelectedResult:
    """Deletes the selected videos where the rules allow it. The rest are left as they are."""
    unique = list(dict.fromkeys(video_pks))
    videos = db.scalars(select(Video).where(Video.id.in_(unique))).all()

    paths: list[Path] = []
    deleted_files = 0
    deleted_rows = 0
    for video in videos:
        if not _deletable(video.download_status):
            continue
        if video.download_status == "ready":
            deleted_files += 1
        else:
            deleted_rows += 1
        path = _remove_video(db, video)
        if path is not None:
            paths.append(path)

    _commit_then_remove(db, paths)
    logger.info("Selected deletion: %d files, %d rows", deleted_files, deleted_rows)
    return DeleteSelectedResult(
        deleted_files=deleted_files,
        deleted_rows=deleted_rows,
        skipped=len(unique) - deleted_files - deleted_rows,
    )
