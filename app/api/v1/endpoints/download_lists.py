"""Download lists: named sets of channels that a download picks at once. Administrators only."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.schemas.common import Message
from app.schemas.download_list import DownloadListChannels, DownloadListCreate, DownloadListRead
from app.services import download_list_service
from app.services.download_list_service import NameTakenError

router = APIRouter(prefix="/download-lists", tags=["download-lists"])

DbSession = Annotated[Session, Depends(get_db)]


def _name_taken(name: str) -> ApiError:
    return ApiError(409, "list_name_taken", name=name)


@router.get("", response_model=list[DownloadListRead], summary="List the download lists")
def list_download_lists(db: DbSession) -> list[DownloadListRead]:
    return download_list_service.list_lists(db)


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
