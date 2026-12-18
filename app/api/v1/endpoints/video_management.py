"""Endpoints that manage the stored videos. Downloads are not involved except through the files."""

from dataclasses import asdict
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.lookup import found
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.video import Video
from app.schemas.common import Message
from app.schemas.video_management import (
    DeletedCountRead,
    DeleteSelectedRequest,
    DeleteSelectedResult,
    ManagedVideoList,
    ManagedVideoRead,
    ManagementSummaryRead,
    NotDownloadedRead,
)
from app.services import video_management_service as management

router = APIRouter(prefix="/video-management", tags=["video-management"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/summary",
    response_model=ManagementSummaryRead,
    summary="How many stored videos there are in each state, and the disk space of the downloaded ones",
)
def get_summary(db: DbSession) -> ManagementSummaryRead:
    result = management.summary(db)
    return ManagementSummaryRead(**asdict(result))


@router.get(
    "/not-downloaded",
    response_model=NotDownloadedRead,
    summary="How many stored videos were never downloaded",
)
def count_not_downloaded(db: DbSession) -> NotDownloadedRead:
    return NotDownloadedRead(count=management.not_downloaded_count(db))


@router.delete(
    "/not-downloaded",
    response_model=DeletedCountRead,
    summary="Delete the stored videos that were never downloaded, with their reactions and watch records",
)
def delete_not_downloaded(db: DbSession) -> DeletedCountRead:
    return DeletedCountRead(count=management.delete_not_downloaded(db))


@router.delete(
    "/downloaded/{video_id}",
    response_model=Message,
    summary="Delete the file of a downloaded video; its row stays, marked deleted",
)
def delete_downloaded_video(video_id: int, db: DbSession) -> Message:
    video = found(db.get(Video, video_id), "video_not_found")
    try:
        management.delete_download_file(db, video)
    except management.NotDownloadedError as exc:
        raise ApiError(409, "only_downloaded_deletable") from exc
    return Message(message="Video deleted")


@router.get(
    "/videos",
    response_model=ManagedVideoList,
    summary="Stored videos, downloaded and never downloaded, filtered and sorted",
)
def list_videos(
    db: DbSession,
    status: Annotated[
        Literal["all", "downloaded", "stored", "in_progress"], Query()
    ] = "all",
    format: Annotated[Literal["all", "video", "short"], Query()] = "all",
    watched: Annotated[Literal["all", "yes", "no"], Query(description="yes: played; no: never played")] = "all",
    q: Annotated[str | None, Query(max_length=200)] = None,
    sort: Annotated[Literal["title", "channel", "duration", "published"], Query()] = "title",
    order: Annotated[Literal["asc", "desc"], Query()] = "asc",
) -> ManagedVideoList:
    rows = management.list_managed_videos(
        db,
        status=status,
        format=format,
        watched=watched,
        q=q.strip() if q else None,
        sort=sort,
        descending=order == "desc",
    )
    items = [
        ManagedVideoRead(
            id=row.video.id,
            video_id=row.video.video_id,
            title=row.video.title,
            channel_title=row.channel_title,
            channel_id=row.channel_id,
            view_count=row.video.view_count,
            format=row.video.format,
            duration=row.video.duration,
            published_at=row.video.published_at,
            download_status=row.video.download_status,
            has_history=row.has_history,
            deletable=row.deletable,
            file_size=row.file_size,
        )
        for row in rows
    ]
    return ManagedVideoList(items=items, total=len(items))


@router.post(
    "/delete-selected",
    response_model=DeleteSelectedResult,
    summary="Delete the selected videos where the rules allow it",
)
def delete_selected_videos(payload: DeleteSelectedRequest, db: DbSession) -> DeleteSelectedResult:
    result = management.delete_selected(db, payload.ids)
    return DeleteSelectedResult(
        deleted_files=result.deleted_files,
        deleted_rows=result.deleted_rows,
        skipped=result.skipped,
    )
