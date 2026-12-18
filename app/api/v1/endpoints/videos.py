"""Video endpoints."""

import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from subs_kit import tracks as media_tracks

from app.api.auth import get_current_user
from app.api.lookup import found
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.channel import Channel
from app.models.user import User
from app.models.video import Video, not_deleted
from app.schemas.media_tracks import AudioTrackRead, MediaTracksRead, SubtitleTrackRead
from app.schemas.video import VideoFilters, VideoRead
from app.services import category_service, download_location, feed_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/videos", tags=["videos"])

DbSession = Annotated[Session, Depends(get_db)]
AudioQuery = Annotated[int, Query(ge=0, description="Audio track, from the tracks of the video.")]


@router.get("", response_model=list[VideoRead], summary="List videos", dependencies=[Depends(get_current_user)])
def list_videos(
    db: DbSession,
    filters: Annotated[VideoFilters, Depends()],
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=500)] = 40,
) -> list[VideoRead]:
    """Stored videos matching the filters, one page at a time. Newest first by default."""
    rows = feed_service.list_videos(db, filters, skip=skip, limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]


@router.get("/feed", response_model=list[VideoRead], summary="Random feed of a user", dependencies=[Depends(get_current_user)])
def read_feed(
    user_id: Annotated[int, Query(ge=1, description="The user whose feed this is.")],
    db: DbSession,
    filters: Annotated[VideoFilters, Depends()],
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=500)] = 40,
) -> list[VideoRead]:
    """One page of the user's feed: unwatched videos, in an order weighted by channel rate.

    The ``format`` parameter is required and takes one value: ``video`` for long videos, or
    ``short`` for Shorts. Each kind has its own rates, so each feed is ordered by its own.
    Takes the other filters of ``GET /videos``; ``sort`` and ``unwatched_by`` are set by the feed.
    Send the same ``seed`` with every page, or the pages can repeat.
    """
    found(db.get(User, user_id), "user_not_found")
    if filters.formats is None or len(filters.formats) != 1:
        raise ApiError(422, "feed_needs_format")
    rows = feed_service.list_feed(
        db, user_id, filters, filters.formats[0], skip=skip, limit=limit
    )
    return [feed_service.to_video_read(video, channel) for video, channel in rows]


@router.get(
    "/by-video-id/{video_id}",
    response_model=VideoRead,
    summary="Get a video by its YouTube id",
    dependencies=[Depends(get_current_user)],
)
def read_video_by_youtube_id(video_id: str, db: DbSession) -> VideoRead:
    row = found(
        db.execute(
            select(Video, Channel)
            .join(Channel, Video.channel_id == Channel.id)
            .where(Video.video_id == video_id, not_deleted())
        ).first(),
        "video_not_found",
    )
    return feed_service.to_video_read(*row)


@router.get("/categories", response_model=list[str], summary="Most common video categories", dependencies=[Depends(get_current_user)])
def read_categories(db: DbSession, limit: Annotated[int, Query(ge=1, le=50)] = 8) -> list[str]:
    """Most common categories of the regular videos, from the database."""
    return category_service.common_categories(db, limit=limit)


#: Media types of the downloaded files. Other suffixes are guessed from the name.
_DOWNLOAD_MEDIA_TYPES = {".mp4": "video/mp4", ".webm": "video/webm", ".m4a": "audio/mp4"}


def _downloaded_path(video: Video) -> Path:
    if video.download_status != "ready" or not video.location:
        raise ApiError(404, "video_not_downloaded")
    path = Path(video.location)
    if not path.is_file():
        raise ApiError(404, "file_not_found")
    return path


@router.get(
    "/{video_id}/tracks",
    response_model=MediaTracksRead,
    summary="Audio and subtitle tracks of a downloaded video",
    dependencies=[Depends(get_current_user)],
)
def read_video_tracks(video_id: int, db: DbSession) -> MediaTracksRead:
    """Audio tracks of the file, and its subtitles: the ones inside it and the files beside."""
    path = _downloaded_path(found(db.get(Video, video_id), "video_not_found"))
    return tracks_read(path)


@router.get(
    "/{video_id}/subtitles/{track_id}",
    response_class=Response,
    summary="WebVTT subtitles of a downloaded video",
)
def read_video_subtitles(video_id: int, track_id: str, db: DbSession) -> Response:
    path = _downloaded_path(found(db.get(Video, video_id), "video_not_found"))
    return subtitles_response(path, track_id)


@router.get(
    "/{video_id}/file",
    response_class=FileResponse,
    summary="Stream the downloaded file of a video",
)
def read_video_file(
    video_id: int,
    db: DbSession,
    audio: AudioQuery = 0,
) -> FileResponse:
    """Streams the file of a downloaded video. Range requests let the player seek."""
    path = media_tracks.select_audio(
        _downloaded_path(found(db.get(Video, video_id), "video_not_found")),
        audio,
        download_location.track_cache_dir(),
    )
    return FileResponse(path, media_type=_DOWNLOAD_MEDIA_TYPES.get(path.suffix.lower()))


def tracks_read(path: Path, beside: Path | None = None) -> MediaTracksRead:
    """The tracks of a file, as the API gives them. Shared with the local videos (`beside`: the
    folder of their subtitle files, when it is not the one of the file)."""
    tracks = media_tracks.tracks_of(path, beside)
    return MediaTracksRead(
        audio=[
            AudioTrackRead(
                index=track.index,
                language=track.language,
                title=track.title,
                channels=track.channels,
            )
            for track in tracks.audio
        ],
        subtitles=[
            SubtitleTrackRead(
                id=track.id,
                language=track.language,
                title=track.title,
                source=track.source,
                format=track.format,
            )
            for track in tracks.subtitles
        ],
    )


def subtitles_response(path: Path, track_id: str, beside: Path | None = None) -> Response:
    text = media_tracks.subtitle_vtt(path, track_id, download_location.track_cache_dir(), beside)
    return Response(content=text, media_type="text/vtt", headers={"Cache-Control": "no-cache"})
