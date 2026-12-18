"""Download lists: named sets of channels, kept for the downloads."""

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
