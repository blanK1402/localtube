"""Schemas for the sync endpoint."""

from pydantic import BaseModel, Field


class SyncRequest(BaseModel):
    """Channels to sync and how many of their latest uploads to store."""

    channels: list[str] = Field(
        min_length=1,
        max_length=50,
        examples=[["UC_x5XG1OV2P6uZZ5FSM9Ttw", "https://www.youtube.com/channel/UC8butISFwT-Wl7EV0hUK0BQ"]],
        description="YouTube channel ids or channel URLs. A channel that is not stored yet is created.",
    )
    limit: int = Field(
        default=10,
        ge=1,
        le=50,
        description="Number of latest uploads stored for each channel.",
    )


class ChannelSyncRead(BaseModel):
    """What the sync did for one channel."""

    reference: str = Field(description="The channel id or URL as it was sent.")
    channel_id: str | None = Field(default=None, description="YouTube id of the channel.")
    name: str | None = None
    stored: int = Field(default=0, description="Videos stored or refreshed for the channel.")
    error: str | None = Field(default=None, description="Why the channel was not synced.")
