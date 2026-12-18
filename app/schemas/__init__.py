"""Pydantic schemas (API input/output)."""

from app.schemas.channel import ChannelListItem, ChannelRead
from app.schemas.common import ErrorResponse, HealthResponse, Message
from app.schemas.sync import ChannelSyncRead, SyncRequest
from app.schemas.user import UserCreate, UserDetail, UserRead
from app.schemas.video import VideoDownloadRequest, VideoRead
from app.schemas.watched_video import (
    WatchedVideoCreate,
    WatchedVideoDetail,
    WatchedVideoRead,
)

__all__ = [
    "ChannelListItem",
    "ChannelRead",
    "ChannelSyncRead",
    "ErrorResponse",
    "HealthResponse",
    "Message",
    "SyncRequest",
    "UserCreate",
    "UserDetail",
    "UserRead",
    "VideoDownloadRequest",
    "VideoRead",
    "WatchedVideoCreate",
    "WatchedVideoDetail",
    "WatchedVideoRead",
]
