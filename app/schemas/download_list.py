"""Schemas for the download lists."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class DownloadListCreate(BaseModel):
    """Name of a new download list, or of a list being renamed."""

    name: str = Field(min_length=1, max_length=64)


class DownloadListRead(BaseModel):
    """A download list and the database ids of its channels."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    channel_ids: list[int] = Field(default_factory=list)
    auto_download: bool = False
    auto_kind: str = "video"
    auto_quality: int | None = None
    auto_since: datetime | None = None


class DownloadListChannels(BaseModel):
    """The channels of a list, by database id. Empty clears the list."""

    channel_ids: list[int] = Field(max_length=500)


AutoKind = Literal["all", "video", "short"]


class DownloadListAuto(BaseModel):
    """The auto download of a list: on or off, what it takes, and in which quality (None: the default)."""

    enabled: bool
    kind: AutoKind = "video"
    quality: int | None = Field(default=None, ge=144, le=1080)


class AutoDownloadSettings(BaseModel):
    """How often the server looks for new uploads, in minutes."""

    interval_minutes: int = Field(ge=5, le=1440)


class AutoDownloadChannelResult(BaseModel):
    """What one look found in a channel."""

    channel_id: int
    name: str
    queued: int = 0
    error: str | None = None


class AutoDownloadRun(BaseModel):
    """One look at the channels of the lists with auto download."""

    started_at: datetime
    finished_at: datetime
    channels: int
    queued: int
    errors: int
    #: The channels with something queued or an error; the quiet ones are left out.
    details: list[AutoDownloadChannelResult] = Field(default_factory=list)


class AutoDownloadStatus(BaseModel):
    """The watcher: how often it looks, when it looked last and when it looks next."""

    interval_minutes: int
    lists: int
    channels: int
    running: bool
    next_run_at: datetime | None = None
    last_run: AutoDownloadRun | None = None
