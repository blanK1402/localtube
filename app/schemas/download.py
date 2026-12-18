"""Schemas for the downloads."""

from typing import Literal

from pydantic import BaseModel, Field

from app.models.video import DownloadStatus, VideoFormat


class DownloadProgressRead(BaseModel):
    """Progress of a running download. Counts are null until yt-dlp reports them."""

    id: int = Field(description="Primary key of the video being downloaded.")
    downloaded_bytes: int | None = None
    total_bytes: int | None = None
    speed: float | None = None
    eta: int | None = None


class DiscardFailedRequest(BaseModel):
    """Downloads to take out of the downloads: the failed ones, or the ones in the queue."""

    ids: list[int] = Field(min_length=1, max_length=5000, description="Primary keys of the videos.")


class LatestDownloadRequest(BaseModel):
    """Channels whose latest uploads are downloaded, and the kind of video to keep."""

    channels: list[int] = Field(
        min_length=1,
        max_length=200,
        description="Primary keys of the stored channels.",
    )
    limit: int = Field(
        default=5,
        ge=1,
        le=50,
        description=(
            "Videos per channel. Long videos or all kinds: the latest uploads, including those "
            "already downloaded. Shorts: new Shorts to queue, skipping those already downloaded."
        ),
    )
    kind: Literal["all"] | VideoFormat = Field(
        default="all",
        description="Keep only long videos or only Shorts, or both.",
    )
    quality: int | None = Field(
        default=None,
        ge=144,
        le=1080,
        description="Highest video height to download, up to 1080. Null uses the default quality of "
        "the settings. Ignored for audio only.",
    )
    audio_only: bool = Field(
        default=False,
        description="Download only the audio of each video.",
    )
    audio_kbps: int | None = Field(
        default=None,
        ge=32,
        le=320,
        description="Audio bitrate in kbps when audio only. Null keeps the best.",
    )
    max_age_days: Literal[1, 3, 5, 7] | None = Field(
        default=None,
        description=(
            "Only uploads from the last 1, 3, 5 or 7 days. Null keeps every upload. Videos already "
            "downloaded or queued are always skipped."
        ),
    )


class DownloadCheckRead(BaseModel):
    """What is known about a video before it is downloaded."""

    qualities: list[int] = Field(description="Heights that can be downloaded for the video.")
    download_status: DownloadStatus | None = Field(
        default=None,
        description="Status of the video if it is already stored or queued; null if it is not.",
    )


class DownloadCountRead(BaseModel):
    """How many downloads an action on several of them changed."""

    count: int


class LatestDownloadChannelRead(BaseModel):
    """What happened with the latest uploads of one channel."""

    channel_id: int
    name: str
    queued: int = 0
    error: str | None = None


class LatestDownloadResult(BaseModel):
    """Videos put in the download queue, and the result of each channel."""

    queued: int
    channels: list[LatestDownloadChannelRead]
