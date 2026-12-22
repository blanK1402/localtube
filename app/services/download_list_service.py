"""Download lists: named sets of channels, kept for the downloads."""

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.channel import Channel
from app.models.download_list import DownloadList
from app.schemas.download_list import DownloadListRead


class NameTakenError(Exception):
    """Another list already has this name."""


def _read(download_list: DownloadList) -> DownloadListRead:
    return DownloadListRead(
        id=download_list.id,
        name=download_list.name,
        channel_ids=[channel.id for channel in download_list.channels],
        auto_download=download_list.auto_download,
        auto_kind=download_list.auto_kind,
        auto_quality=download_list.auto_quality,
        auto_since=download_list.auto_since,
    )


def list_lists(db: Session) -> list[DownloadListRead]:
    """Every list by name, with its channels."""
    lists = db.scalars(select(DownloadList).order_by(DownloadList.name)).all()
    return [_read(download_list) for download_list in lists]


def _name_taken(db: Session, name: str, except_id: int | None = None) -> bool:
    query = select(DownloadList.id).where(func.lower(func.btrim(DownloadList.name)) == name.strip().lower())
    if except_id is not None:
        query = query.where(DownloadList.id != except_id)
    return db.execute(query).first() is not None


def create_list(db: Session, name: str) -> DownloadListRead:
    """Creates an empty list. Raises NameTakenError if the name is in use."""
    if _name_taken(db, name):
        raise NameTakenError(name)
    download_list = DownloadList(name=name)
    db.add(download_list)
    db.commit()
    return _read(download_list)


def rename_list(db: Session, list_id: int, name: str) -> DownloadListRead | None:
    """Renames a list. None if it does not exist. Raises NameTakenError if the name is in use."""
    download_list = db.get(DownloadList, list_id)
    if download_list is None:
        return None
    if _name_taken(db, name, except_id=list_id):
        raise NameTakenError(name)
    download_list.name = name
    db.commit()
    return _read(download_list)


def set_channels(db: Session, list_id: int, channel_ids: list[int]) -> DownloadListRead | None:
    """Sets the channels of a list. Ids of channels not stored are left out. None if the list does not exist."""
    download_list = db.get(DownloadList, list_id)
    if download_list is None:
        return None
    channels = db.scalars(select(Channel).where(Channel.id.in_(channel_ids))).all() if channel_ids else []
    download_list.channels = list(channels)
    db.commit()
    return _read(download_list)


def delete_list(db: Session, list_id: int) -> bool:
    """Deletes a list; its channels stay stored. False if the list does not exist."""
    download_list = db.get(DownloadList, list_id)
    if download_list is None:
        return False
    db.delete(download_list)
    db.commit()
    return True


def set_auto(
    db: Session, list_id: int, *, enabled: bool, kind: str, quality: int | None
) -> DownloadListRead | None:
    """Turns the auto download of a list on or off. Turning it on starts counting from now, so the
    uploads published before are never downloaded by it. None if the list does not exist."""
    download_list = db.get(DownloadList, list_id)
    if download_list is None:
        return None
    if enabled and not download_list.auto_download:
        download_list.auto_since = datetime.now(timezone.utc)
    download_list.auto_download = enabled
    download_list.auto_kind = kind
    download_list.auto_quality = quality
    db.commit()
    return _read(download_list)
