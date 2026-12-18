"""Schemas for the management of the stored videos."""

from datetime import datetime

from pydantic import BaseModel, Field


class NotDownloadedRead(BaseModel):
    """Stored videos that were never downloaded: all of them can be deleted."""

    count: int


class DeletedCountRead(BaseModel):
    """How many videos were deleted."""

    count: int


class ManagedVideoRead(BaseModel):
    """A stored video in the management list."""

    id: int
    video_id: str
    title: str
    channel_title: str | None
    channel_id: str | None = None
    view_count: int | None = None
    format: str | None
    duration: int
    published_at: datetime | None
    #: ``ready``, a download status, or null when it was never downloaded. Deleted videos are not listed.
    download_status: str | None
    #: A reaction or a watch record points to the video. Deleting the video deletes them too.
    has_history: bool
    #: The deletion rules allow deleting it from the management list.
    deletable: bool
    #: Size in bytes of the downloaded file, or null when there is no file on disk.
    file_size: int | None = None


class ManagementSummaryRead(BaseModel):
    """How many stored videos there are in each state, and the space the downloaded ones take."""

    total: int
    downloaded: int
    stored: int
    in_progress: int = Field(description="Queued, downloading, paused or failed.")
    downloaded_bytes: int
    cleanup_deletable: int = Field(description="Never downloaded: the cleanup deletes them.")
    watched: int = Field(description="Stored videos with a watch record.")
    unwatched: int = Field(description="Stored videos without a watch record.")


class ManagedVideoList(BaseModel):
    items: list[ManagedVideoRead]
    total: int


class DeleteSelectedRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=5000, description="Primary keys of the videos to delete.")


class DeleteSelectedResult(BaseModel):
    deleted_files: int
    deleted_rows: int
    skipped: int
