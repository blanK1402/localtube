"""The downloaded videos subtitles can be searched for.

A video is listed only when its file is on disk.
"""

from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.channel import Channel
from app.models.video import Video
from app.schemas.opensubtitles import SubtitleSource


@dataclass(frozen=True, slots=True)
class LibraryItem:
    source: SubtitleSource
    item_id: int
    title: str
    #: The channel of the video; None when it has none.
    subtitle: str | None
    #: The video's file. The subtitle is saved beside it.
    path: Path


def list_library(db: Session) -> list[LibraryItem]:
    """Every downloaded video whose file is on disk."""
    items = _youtube(db)
    return [item for item in items if item.path.is_file()]


def find(db: Session, source: SubtitleSource, item_id: int) -> LibraryItem | None:
    """One downloaded video, or None when it is not there or its file is missing."""
    for item in list_library(db):
        if item.source == source and item.item_id == item_id:
            return item
    return None


def _youtube(db: Session) -> list[LibraryItem]:
    rows = db.execute(
        select(Video.id, Video.title, Video.location, Channel.name)
        .outerjoin(Channel, Channel.id == Video.channel_id)
        .where(Video.download_status == "ready", Video.location.is_not(None))
    ).all()
    return [
        LibraryItem("yt", video_id, title, channel, Path(location))
        for video_id, title, location, channel in rows
    ]
