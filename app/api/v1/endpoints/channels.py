"""Channel endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import require_admin, require_self_or_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.channel import Channel
from app.schemas.channel import (
    ChannelListItem,
    ChannelRateRequest,
    ChannelRead,
    ChannelSyncRequest,
    ChannelSyncResult,
    RateResetResult,
)
from app.schemas.common import Message
from app.services import asset_service, channel_service, populate_service, rate_service
from app.services.youtube_api import YouTubeApiError, YouTubeClient

router = APIRouter(prefix="/channels", tags=["channels"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[ChannelListItem], summary="List the stored channels", dependencies=[Depends(require_self_or_admin)])
def list_channels(user_id: int, db: DbSession) -> list[ChannelListItem]:
    """Stored channels by name, with the user's stats: videos, likes, rate and follow."""
    return [
        ChannelListItem(
            **ChannelRead.model_validate(channel).model_dump(),
            video_count=stats.video_count,
            like_count=stats.like_count,
            rate=stats.rate,
            subscribed=stats.subscribed,
            category=stats.category,
        )
        for channel, stats in channel_service.list_channels(db, user_id)
    ]


@router.post(
    "/sync",
    response_model=ChannelSyncResult,
    summary="Upsert from YouTube the channels that miss an avatar or a banner",
    dependencies=[Depends(require_admin)],
)
def sync_channels(payload: ChannelSyncRequest, db: DbSession) -> ChannelSyncResult:
    """Refreshes the channels that have no cached avatar or banner: name, avatar and banner from YouTube.

    Channels with both assets cached are left alone, so they cost no YouTube quota. Each channel
    synced costs quota. Ids not stored are skipped.
    """
    if not settings.youtube_api_key:
        raise ApiError(503, "youtube_key_missing")
    query = select(Channel)
    if payload.channel_ids is not None:
        query = query.where(Channel.id.in_(payload.channel_ids))
    youtube_ids = [
        channel.channel_id
        for channel in db.scalars(query).all()
        if not asset_service.avatar_path(channel.channel_id).is_file()
        or not asset_service.banner_path(channel.channel_id).is_file()
    ]
    if not youtube_ids:
        return ChannelSyncResult(synced=0)
    try:
        refreshed = populate_service.refresh_channels(db, YouTubeClient(), channel_ids=youtube_ids)
    except YouTubeApiError as exc:
        raise ApiError(502, "youtube_unreachable", error=str(exc)) from exc
    return ChannelSyncResult(synced=len(refreshed))


@router.post(
    "/rates",
    response_model=Message,
    summary="Recalculate the rate of channels for a user",
    dependencies=[Depends(require_admin)],
)
def refresh_rates(user_id: int, payload: ChannelRateRequest, db: DbSession) -> Message:
    """Recalculates the rate of the channels for the user. Ids not stored are skipped."""
    refreshed = 0
    for channel_id in dict.fromkeys(payload.channel_ids):
        if db.get(Channel, channel_id) is None:
            continue
        rate_service.refresh_channel_rate(db, user_id, channel_id)
        refreshed += 1
    return Message(message=f"Rated {refreshed} channels")


@router.post(
    "/rates/average",
    response_model=RateResetResult,
    summary="Give the channels of a user the average rate",
    dependencies=[Depends(require_admin)],
)
def reset_rates(user_id: int, db: DbSession) -> RateResetResult:
    """Sets the long-video rate of the user's channels with data to their average. Shorts rates are kept."""
    count, average = channel_service.reset_rates_to_average(db, user_id)
    return RateResetResult(channels=count, rate=average)


@router.delete(
    "",
    response_model=Message,
    summary="Delete every channel and all its videos",
    dependencies=[Depends(require_admin)],
)
def delete_all_channels(db: DbSession) -> Message:
    """Deletes every channel, with all its videos and their files."""
    deleted = channel_service.delete_all_channels(db)
    return Message(message=f"Deleted {deleted} channels")


@router.delete(
    "/{channel_id}",
    response_model=Message,
    summary="Delete a channel and all its videos",
    dependencies=[Depends(require_admin)],
)
def delete_channel(channel_id: int, db: DbSession) -> Message:
    """Deletes a channel with all its videos, their files and their reactions and watch records."""
    if not channel_service.delete_channel(db, channel_id):
        raise ApiError(404, "channel_not_found")
    return Message(message="Channel deleted")
