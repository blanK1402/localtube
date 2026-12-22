"""Download lists: named sets of channels that a download picks at once. Administrators only."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.schemas.common import Message
from app.schemas.download_list import (
    AutoDownloadRun,
    AutoDownloadSettings,
    AutoDownloadStatus,
    DownloadListAuto,
    DownloadListChannels,
    DownloadListCreate,
    DownloadListRead,
)
from app.services import auto_download_service, download_list_service
from app.services.download_list_service import NameTakenError

router = APIRouter(prefix="/download-lists", tags=["download-lists"])

DbSession = Annotated[Session, Depends(get_db)]


def _name_taken(name: str) -> ApiError:
    return ApiError(409, "list_name_taken", name=name)


@router.get("", response_model=list[DownloadListRead], summary="List the download lists")
def list_download_lists(db: DbSession) -> list[DownloadListRead]:
    return download_list_service.list_lists(db)


@router.get("/auto", response_model=AutoDownloadStatus, summary="State of the auto download")
def read_auto_download() -> AutoDownloadStatus:
    return auto_download_service.status()


@router.put("/auto/settings", response_model=AutoDownloadStatus, summary="How often the server looks for new uploads")
def update_auto_download(payload: AutoDownloadSettings) -> AutoDownloadStatus:
    auto_download_service.set_interval_minutes(payload.interval_minutes)
    return auto_download_service.status()


@router.post("/auto/check", response_model=AutoDownloadRun, summary="Look for new uploads now")
def check_auto_download() -> AutoDownloadRun:
    """Reads the feed of every channel of the auto lists and queues what is new. Takes a few seconds."""
    try:
        return auto_download_service.run_once()
    except auto_download_service.AlreadyRunningError as exc:
        raise ApiError(409, "auto_download_running") from exc


@router.put("/{list_id}/auto", response_model=DownloadListRead, summary="Turn the auto download of a list on or off")
def set_download_list_auto(list_id: int, payload: DownloadListAuto, db: DbSession) -> DownloadListRead:
    updated = download_list_service.set_auto(
        db, list_id, enabled=payload.enabled, kind=payload.kind, quality=payload.quality
    )
    if updated is None:
        raise ApiError(404, "download_list_not_found")
    return updated


@router.post("", response_model=DownloadListRead, status_code=201, summary="Create a download list")
def create_download_list(payload: DownloadListCreate, db: DbSession) -> DownloadListRead:
    try:
        return download_list_service.create_list(db, payload.name.strip())
    except NameTakenError as exc:
        raise _name_taken(payload.name) from exc


@router.patch("/{list_id}", response_model=DownloadListRead, summary="Rename a download list")
def rename_download_list(list_id: int, payload: DownloadListCreate, db: DbSession) -> DownloadListRead:
    try:
        renamed = download_list_service.rename_list(db, list_id, payload.name.strip())
    except NameTakenError as exc:
        raise _name_taken(payload.name) from exc
    if renamed is None:
        raise ApiError(404, "download_list_not_found")
    return renamed


@router.put("/{list_id}/channels", response_model=DownloadListRead, summary="Set the channels of a download list")
def set_download_list_channels(list_id: int, payload: DownloadListChannels, db: DbSession) -> DownloadListRead:
    updated = download_list_service.set_channels(db, list_id, payload.channel_ids)
    if updated is None:
        raise ApiError(404, "download_list_not_found")
    return updated


@router.delete("/{list_id}", response_model=Message, summary="Delete a download list")
def delete_download_list(list_id: int, db: DbSession) -> Message:
    if not download_list_service.delete_list(db, list_id):
        raise ApiError(404, "download_list_not_found")
    return Message(message="Download list deleted")
