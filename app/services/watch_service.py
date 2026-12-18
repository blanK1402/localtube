"""Watch service: the videos watched by a user and the time spent on them."""

from datetime import UTC, datetime
from typing import cast

from sqlalchemy import delete, exists, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.video import Video
from app.models.video_reaction import VideoReaction
from app.models.watched_video import WatchedVideo


class WatchHasReaction(Exception):
    """The video has a like or a dislike of the user, and a liked video must stay watched."""


def _has_reaction(db: Session, user_id: int, video_id: int) -> bool:
    """Whether the user has a like or a dislike on the video."""
    stmt = select(
        exists().where(VideoReaction.user_id == user_id, VideoReaction.video_id == video_id)
    )
    return bool(db.execute(stmt).scalar())


#: Share of a video left after which it counts as "in progress": past the first fifth, and not
#: finished. Those videos are listed as continue watching. A like also takes them out of the feed
#: (see ``feed_service._left_out_of_feed``); other started videos stay in it.
MIN_CONTINUE_PROGRESS = 0.2
MAX_CONTINUE_PROGRESS = 0.9
#: Share of a video seen after which it counts as watched: the feed leaves it out, and it is listed
#: as watch again.
FINISHED_PROGRESS = 0.9
#: Reports closer than this are ignored: the player reports too often.
MIN_ELAPSED_SECONDS = 5
#: Movement beyond the time that passed by this much is a seek, not playback.
SEEK_TOLERANCE_SECONDS = 3


def progress_credit(elapsed: float, delta_position: int) -> int:
    """Seconds to count for a report: the smaller of the time passed and the movement.

    A paused video counts nothing, and so does a seek.
    """
    if elapsed < MIN_ELAPSED_SECONDS or delta_position <= 0:
        return 0
    if delta_position > elapsed + SEEK_TOLERANCE_SECONDS:
        return 0
    return int(min(elapsed, delta_position))


def _as_utc(moment: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes; they were stored in UTC."""
    if moment is None or moment.tzinfo is not None:
        return moment
    return moment.replace(tzinfo=UTC)


def register_watch(
    db: Session,
    *,
    user_id: int,
    video_id: int,
    position: int,
    now: datetime | None = None,
) -> WatchedVideo | None:
    """Stores the position of a video being watched and counts the seconds.

    The first report creates the record with no seconds counted. Returns ``None`` if the user or
    the video does not exist.
    """
    user = db.get(User, user_id)
    video = db.get(Video, video_id)
    if user is None or video is None:
        return None

    now = now or datetime.now(UTC)
    watch = get_watch(db, user_id=user_id, video_id=video_id)
    if watch is None:
        watch = WatchedVideo(
            user_id=user_id,
            video_id=video_id,
            watched_seconds=0,
            last_position=position,
            last_reported_at=now,
        )
        db.add(watch)
    else:
        last_reported_at = _as_utc(watch.last_reported_at)
        if last_reported_at is not None:
            elapsed = (now - last_reported_at).total_seconds()
            credit = progress_credit(elapsed, position - watch.last_position)
            watched = watch.watched_seconds + credit
            if video.duration > 0:
                watched = min(watched, video.duration)
            watch.watched_seconds = watched
        watch.last_position = position
        watch.last_reported_at = now

    db.commit()
    db.refresh(watch)
    return watch


def list_watch_positions(db: Session, *, user_id: int) -> list[WatchedVideo]:
    """Lists the watched videos of a user that were left after the first second."""
    stmt = select(WatchedVideo).where(
        WatchedVideo.user_id == user_id,
        WatchedVideo.last_position > 0,
    )
    return list(db.scalars(stmt).all())


def get_watch(db: Session, *, user_id: int, video_id: int) -> WatchedVideo | None:
    """Returns the record of a video watched by a user."""
    stmt = select(WatchedVideo).where(
        WatchedVideo.user_id == user_id, WatchedVideo.video_id == video_id
    )
    return db.execute(stmt).scalar_one_or_none()


def delete_watch(db: Session, *, user_id: int, video_id: int) -> bool:
    """Deletes the watch record. ``False`` if it did not exist.

    Raises ``WatchHasReaction`` if the video is liked or disliked: the record stays.
    """
    watch = get_watch(db, user_id=user_id, video_id=video_id)
    if watch is None:
        return False
    if _has_reaction(db, user_id, video_id):
        raise WatchHasReaction
    db.delete(watch)
    db.commit()
    return True


def clear_watched_videos(db: Session, *, user_id: int) -> int:
    """Deletes the watched videos of a user without a like or dislike. Returns how many."""
    reacted = exists().where(
        VideoReaction.user_id == WatchedVideo.user_id,
        VideoReaction.video_id == WatchedVideo.video_id,
    )
    result = cast(
        CursorResult,
        db.execute(delete(WatchedVideo).where(WatchedVideo.user_id == user_id, ~reacted)),
    )
    db.commit()
    return result.rowcount or 0


