"""Schemas for the download lists."""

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


class DownloadListChannels(BaseModel):
    """The channels of a list, by database id. Empty clears the list."""

    channel_ids: list[int] = Field(max_length=500)
