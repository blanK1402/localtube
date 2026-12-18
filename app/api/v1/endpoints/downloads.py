from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from yt_dlp.utils import DownloadError

from app.api.lookup import found
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.video import Video
from app.schemas.download import (
    DiscardFailedRequest,
    DownloadCheckRead,
    DownloadCountRead,
    DownloadProgressRead,
    LatestDownloadRequest,
    LatestDownloadResult,
)
from app.schemas.video import VideoDownloadRequest, VideoRead
from app.services import batch_download_service, download_options, feed_service
from app.services.downloader import (
    check_download,
    clear_queue,
    discard_failed,
    get_progress,
    pause_all,
    pause_download,
    resume_all,
    resume_download,
    retry_all,
    retry_download,
    start_download,
)
from app.services.youtube_api import YouTubeApiError, YouTubeClient

router = APIRouter(prefix="/downloads", tags=["downloads"])

DbSession = Annotated[Session, Depends(get_db)]


def _quality(requested: int | None) -> int:
    """The quality asked for, or the default quality of the settings when none was asked."""
    return download_options.default_quality() if requested is None else requested

@router.post(
    "",
    response_model=VideoRead,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start the download of a video",
)
def start_video_download(payload: VideoDownloadRequest, db: DbSession) -> VideoRead:
    try:
        video = start_download(
            str(payload.url),
            db,
            quality=_quality(payload.quality),
            audio_only=payload.audio_only,
        )
    except DownloadError as exc:
        raise _unreadable(exc) from exc
    return feed_service.to_video_read(video, video.channel)

@router.post(
    "/latest",
    response_model=LatestDownloadResult,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Download the latest uploads of channels, long videos or Shorts",
)
def start_latest_downloads(payload: LatestDownloadRequest, db: DbSession) -> LatestDownloadResult:
    """Queues the latest uploads of each channel. The files download in the background."""
    if not settings.youtube_api_key:
        raise ApiError(503, "youtube_key_missing")
    try:
        return batch_download_service.queue_latest_downloads(
            db,
            YouTubeClient(),
            payload.channels,
            limit=payload.limit,
            kind=payload.kind,
            quality=_quality(payload.quality),
            audio_only=payload.audio_only,
            audio_kbps=payload.audio_kbps,
            max_age_days=payload.max_age_days,
        )
    except YouTubeApiError as exc:
        raise ApiError(502, "youtube_unreachable", error=str(exc)) from exc

@router.get(
    "/check",
    response_model=DownloadCheckRead,
    summary="Qualities of a video, and whether it is already stored",
)
def check_video_download(
    url: Annotated[str, Query(min_length=1, max_length=512)],
    db: DbSession,
) -> DownloadCheckRead:
    try:
        check = check_download(url, db)
    except DownloadError as exc:
        raise _unreadable(exc) from exc
    return DownloadCheckRead(qualities=check.qualities, download_status=check.status)

@router.get(
    "/progress",
    response_model=list[DownloadProgressRead],
    summary="Progress of the downloads that are running",
)
def read_progress() -> list[DownloadProgressRead]:
    return [DownloadProgressRead.model_validate(item) for item in get_progress()]

@router.post(
    "/cancel",
    response_model=DownloadCountRead,
    summary="Remove the chosen queued, downloading or paused videos from the queue",
)
def cancel_downloads(payload: DiscardFailedRequest, db: DbSession) -> DownloadCountRead:
    return DownloadCountRead(count=clear_queue(db, payload.ids))

@router.post(
    "/pause-all",
    response_model=DownloadCountRead,
    summary="Pause every queued or downloading video",
)
def pause_all_downloads(db: DbSession) -> DownloadCountRead:
    return DownloadCountRead(count=pause_all(db))

@router.post(
    "/resume-all",
    response_model=DownloadCountRead,
    summary="Queue again every paused video",
)
def resume_all_downloads(db: DbSession) -> DownloadCountRead:
    return DownloadCountRead(count=resume_all(db))

@router.post(
    "/retry-all",
    response_model=DownloadCountRead,
    summary="Queue again every failed video",
)
def retry_all_downloads(db: DbSession) -> DownloadCountRead:
    return DownloadCountRead(count=retry_all(db))

@router.post(
    "/discard-failed",
    response_model=DownloadCountRead,
    summary="Take the selected failed downloads out of the downloads; they become stored videos",
)
def discard_failed_downloads(payload: DiscardFailedRequest, db: DbSession) -> DownloadCountRead:
    return DownloadCountRead(count=discard_failed(db, payload.ids))

@router.post(
    "/{download_id}/pause",
    response_model=VideoRead,
    summary="Pause a queued or downloading video",
)
def pause_video_download(download_id: int, db: DbSession) -> VideoRead:
    video = _download_or_404(db, download_id)
    if not pause_download(db, video):
        raise ApiError(409, "download_not_active")
    db.refresh(video)
    return feed_service.to_video_read(video, video.channel)

@router.post(
    "/{download_id}/resume",
    response_model=VideoRead,
    summary="Queue again a paused video",
)
def resume_video_download(download_id: int, db: DbSession) -> VideoRead:
    video = _download_or_404(db, download_id)
    if not resume_download(db, video):
        raise ApiError(409, "download_not_paused")
    db.refresh(video)
    return feed_service.to_video_read(video, video.channel)

@router.post(
    "/{download_id}/retry",
    response_model=VideoRead,
    summary="Queue again a failed video",
)
def retry_video_download(download_id: int, db: DbSession) -> VideoRead:
    video = _download_or_404(db, download_id)
    if not retry_download(db, video):
        raise ApiError(409, "download_not_failed")
    db.refresh(video)
    return feed_service.to_video_read(video, video.channel)

def _download_or_404(db: Session, download_id: int) -> Video:
    return found(db.get(Video, download_id), "download_not_found")

def _unreadable(exc: DownloadError) -> ApiError:
    return ApiError(502, "video_unreadable", error=str(exc))
