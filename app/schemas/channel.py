"""Schemas for the Channel entity."""

from pydantic import BaseModel, ConfigDict, Field


class ChannelRead(BaseModel):
    """Response payload holding a channel."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    channel_id: str
    name: str
    url: str | None = None
    channel_avatar: str | None = None
    channel_banner: str | None = None


class ChannelRateRequest(BaseModel):
    """Database ids of the channels whose rate to recalculate."""

    channel_ids: list[int] = Field(min_length=1, max_length=500)


class RateResetResult(BaseModel):
    """What resetting the rates did: how many channels got the average, and the average (None when no channel
    had a rate to average)."""

    channels: int
    rate: float | None


class ChannelSyncRequest(BaseModel):
    """Database ids of the channels to sync. None syncs every stored channel."""

    channel_ids: list[int] | None = Field(default=None, max_length=500)


class ChannelSyncResult(BaseModel):
    """How many channels were synced: name, avatar and banner upserted from YouTube."""

    synced: int


class ChannelListItem(ChannelRead):
    """A stored channel with its stats for the user who asks."""

    video_count: int = Field(default=0, description="Videos stored for the channel.")
    like_count: int = Field(default=0, description="Videos of the channel the user likes.")
    rate: float | None = Field(
        default=None,
        description="Score from 0 to 1 of the channel for the user. Null until computed.",
    )
    subscribed: bool = Field(default=False, description="Whether the user follows the channel.")
    category: str | None = Field(
        default=None,
        description="The category most of the channel's long videos have. Null when none has one.",
    )
