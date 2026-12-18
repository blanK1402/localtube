"""Schemas for the WatchedVideo entity."""

from pydantic import BaseModel, ConfigDict, Field


class WatchedVideoCreate(BaseModel):
    """Payload used to report the progress of a video while it plays."""

    video_id: int = Field(ge=1, examples=[1])
    position: int = Field(
        ge=0,
        examples=[120],
        description=(
            "Second of the video the player is at now. The server computes the seconds to "
            "count from the previous report, so sending the same position twice counts nothing."
        ),
    )
    closed: bool = Field(
        default=False,
        description=(
            "True when the user closes the video (pause, end or leaving the page). The server "
            "then recomputes the rate of the video's channel for the user."
        ),
    )


class WatchedVideoRead(BaseModel):
    """Response payload holding a watched video."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    video_id: int
    watched_seconds: int
    last_position: int


class WatchedVideoDetail(WatchedVideoRead):
    """Response payload holding a watched video with the data of the video."""

    video_title: str | None = None
    video_duration: int | None = None
    video_url: str | None = None


class WatchPositionRead(BaseModel):
    """Where a user left a watched video: its id and the second."""

    model_config = ConfigDict(from_attributes=True)

    video_id: int
    last_position: int
