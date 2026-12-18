"""Sync endpoint."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ApiError
from app.schemas.sync import ChannelSyncRead, SyncRequest
from app.services import sync_service
from app.services.youtube_api import YouTubeApiError, YouTubeClient

router = APIRouter(prefix="/sync", tags=["sync"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "",
    response_model=list[ChannelSyncRead],
    summary="Store the latest uploads of channels, creating the missing ones",
)
def sync_channels(db: DbSession, payload: SyncRequest) -> list[ChannelSyncRead]:
    """Stores the latest uploads of the channels, creating the ones not stored yet.

    Each channel costs YouTube quota.
    """
    if not settings.youtube_api_key:
        raise ApiError(503, "youtube_key_missing")

    try:
        return sync_service.sync_channels(db, YouTubeClient(), payload.channels, limit=payload.limit)
    except YouTubeApiError as exc:
        raise ApiError(502, "youtube_unreachable", error=str(exc)) from exc
