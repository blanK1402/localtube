"""Shapes of the rate algorithm's parameters on the settings page."""

from pydantic import BaseModel, Field


class AlgorithmRead(BaseModel):
    """The values in use. ``*_default`` are the built-in ones, shown as a hint."""

    weight_follow: float
    weight_watched_seconds: float
    weight_like: float
    weight_dislike: float
    watched_max: float
    watched_saturation: float
    #: None: the new channels get the measured average, or the built-in value.
    new_channel_rate_video: float | None
    new_channel_rate_short: float | None
    #: Rate a new channel gets right now, whichever source it comes from.
    new_channel_rate_video_effective: float
    new_channel_rate_short_effective: float


class AlgorithmWrite(BaseModel):
    """One parameter to save. Null clears a new-channel rate, the only ones that can be cleared."""

    name: str = Field(max_length=64)
    value: float | None = None
