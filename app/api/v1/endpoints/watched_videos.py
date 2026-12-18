"""Watched video endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.auth import require_self_or_admin
from app.api.lookup import found
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.user import User
from app.models.watched_video import WatchedVideo
from app.schemas.common import Message
from app.schemas.video import VideoRead
from app.schemas.watched_video import (
    WatchedVideoCreate,
    WatchedVideoDetail,
    WatchPositionRead,
)
from app.services import feed_service, rate_service, user_service, watch_service

router = APIRouter(
    prefix="/users/{user_id}/watched-videos",
    tags=["watched-videos"],
    dependencies=[Depends(require_self_or_admin)],
)

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "",
    response_model=WatchedVideoDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Report the position of a video that is playing",
)
def register_watch(
    user_id: int,
    payload: WatchedVideoCreate,
    db: DbSession,
) -> WatchedVideoDetail:
    """Stores the position of the video and counts the seconds watched since the last report.

    The server clock measures the time between reports, so the client cannot inflate it.
    """
    watch = found(
        watch_service.register_watch(
            db,
            user_id=user_id,
            video_id=payload.video_id,
            position=payload.position,
        ),
        "user_or_video_not_found",
    )
    channel_id = watch.video.channel_id
    if payload.closed and channel_id is not None:
        rate_service.refresh_channel_rate(db, user_id=user_id, channel_id=channel_id)
    return _to_detail(watch)


@router.get(
    "/positions",
    response_model=list[WatchPositionRead],
    summary="List where the watched videos were left",
)
def list_watch_positions(user_id: int, db: DbSession) -> list[WatchPositionRead]:
    """Second where the user left each watched video. Videos left at 0 are not listed.

    Declared before ``/{video_id}``, so ``positions`` is not read as a video id.
    """
    watches = watch_service.list_watch_positions(db, user_id=user_id)
    return [WatchPositionRead.model_validate(watch) for watch in watches]


@router.get(
    "/continue",
    response_model=list[VideoRead],
    summary="List the long videos left in progress",
)
def list_continue_watching(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[VideoRead]:
    """Long videos the user left past the first fifth and before the end, most recent first."""
    found(db.get(User, user_id), "user_not_found")
    rows = user_service.list_continue_watching(db, user_id, limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]


@router.get(
    "/finished",
    response_model=list[VideoRead],
    summary="List the long videos watched to the end",
)
def list_watch_again(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> list[VideoRead]:
    """Long videos the user watched to the end, most recent first. They leave the feed."""
    found(db.get(User, user_id), "user_not_found")
    rows = user_service.list_watch_again(db, user_id, limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]


@router.get("/{video_id}", response_model=WatchedVideoDetail, summary="Get a watched video")
def read_watched_video(user_id: int, video_id: int, db: DbSession) -> WatchedVideoDetail:
    """Returns the record of a video watched by a user."""
    watch = found(
        watch_service.get_watch(db, user_id=user_id, video_id=video_id),
        "watched_video_not_found",
    )
    return _to_detail(watch)


@router.delete("/{video_id}", response_model=Message, summary="Delete a watched video")
def delete_watched_video(user_id: int, video_id: int, db: DbSession) -> Message:
    """Deletes the record of a video watched by a user. A liked or disliked video keeps it."""
    try:
        deleted = watch_service.delete_watch(db, user_id=user_id, video_id=video_id)
    except watch_service.WatchHasReaction:
        raise ApiError(409, "video_has_reaction") from None
    if not deleted:
        raise ApiError(404, "watched_video_not_found")
    return Message(message="Watched video deleted")


@router.delete("", response_model=Message, summary="Delete every watched video")
def clear_watched_videos(user_id: int, db: DbSession) -> Message:
    """Deletes the watched videos of a user that have no like or dislike. The others stay."""
    deleted = watch_service.clear_watched_videos(db, user_id=user_id)
    return Message(message=f"Deleted {deleted} watched videos")


def _to_detail(watch: WatchedVideo) -> WatchedVideoDetail:
    """Builds the detailed payload of a watched video."""
    detail = WatchedVideoDetail.model_validate(watch)
    video = watch.video
    if video is not None:
        detail.video_title = video.title
        detail.video_duration = video.duration
        detail.video_url = video.url
    return detail
