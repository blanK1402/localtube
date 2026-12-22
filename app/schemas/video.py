"""Schemas for the Video entity."""

from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel, Field

from app.models.video import VideoFormat
from app.services.search_query import SearchDuration, VideoSort


class VideoRead(BaseModel):
    """A stored video with its channel's data, as every endpoint returns videos."""

    id: int
    video_id: str
    title: str
    description: str | None = None
    url: str
    channel_pk: int | None = None
    channel_id: str | None = None
    channel_title: str | None = None
    channel_avatar: str | None = None
    published_at: str | None = None
    duration_seconds: int | None = None
    format: VideoFormat = VideoFormat.VIDEO
    category: str | None = None
    view_count: int | None = None
    like_count: int | None = None
    tags: list[str] = Field(default_factory=list)
    location: str | None = None
    download_status: str | None = None


class VideoDownloadRequest(BaseModel):
    """Payload used to request the download of a video."""

    url: str = Field(
        examples=["https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    )
    quality: int | None = Field(
        default=None,
        ge=144,
        le=1080,
        description="Highest video height to download, in pixels. Up to 1080. Null uses the default "
        "quality of the settings.",
    )
    audio_only: bool = Field(
        default=False,
        description="If true downloads the audio only, in m4a format.",
    )


@dataclass
class VideoFilters:
    """Filters, sort and seed of ``GET /videos``. Each field is a query parameter."""

    q: Annotated[
        str | None,
        Query(min_length=1, max_length=100, description="Words of the title or the channel name."),
    ] = None
    formats: Annotated[
        list[VideoFormat] | None,
        Query(alias="format", description="Kinds of video. All of them when omitted."),
    ] = None
    channel_id: Annotated[int | None, Query(ge=1, description="Videos of this channel.")] = None
    channel_youtube_id: Annotated[
        str | None,
        Query(min_length=1, max_length=64, description="Videos of this YouTube channel."),
    ] = None
    category: Annotated[str | None, Query(min_length=1, max_length=64)] = None
    tag: Annotated[str | None, Query(min_length=1, max_length=128, description="A tag the video has.")] = None
    status: Annotated[
        Literal["any", "downloaded", "ready"],
        Query(
            description="``downloaded``: any download, queued or not. ``ready``: the file is on disk.",
        ),
    ] = "any"
    unwatched_by: Annotated[
        int | None,
        Query(ge=1, description="Only the videos this user has not watched yet."),
    ] = None
    followed_by: Annotated[
        int | None,
        Query(ge=1, description="Only the videos of the channels this user follows."),
    ] = None
    duration: Annotated[SearchDuration, Query()] = "any"
    sort: Annotated[VideoSort, Query()] = "newest"
    seed: Annotated[
        int | None,
        Query(description="Seed of ``sort=random``. The same seed gives the same order."),
    ] = None
