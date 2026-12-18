"""ORM model for the videos table."""

from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Literal, get_args

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.checks import one_of

if TYPE_CHECKING:
    from app.models.channel import Channel
    from app.models.watched_video import WatchedVideo

class VideoFormat(StrEnum):
    """Kind of a video: a regular video or a Short. The values are stored in the database."""

    VIDEO = "video"
    SHORT = "short"


#: ``deleted``: the video was downloaded, its file was removed, and its row is kept so it is never downloaded again.
DownloadStatus = Literal["queued", "downloading", "paused", "ready", "failed", "deleted"]


def not_deleted():
    """Condition for the views: a deleted video keeps its row in the database only, it is never listed."""
    return Video.download_status.is_distinct_from("deleted")


class Video(Base):
    """A video downloaded and stored on disk."""

    __tablename__ = "videos"
    __table_args__ = (
        one_of("format", [kind.value for kind in VideoFormat]),
        Index("ix_videos_tags", "tags", postgresql_using="gin"),
        one_of("download_status", get_args(DownloadStatus)),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    video_id: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    url: Mapped[str] = mapped_column(String(512), nullable=False)
    #: Length in seconds. 0 when YouTube did not report one (live streams, for example).
    duration: Mapped[int] = mapped_column(Integer, nullable=False)
    location: Mapped[str | None] = mapped_column(Text, nullable=True)
    download_status: Mapped[DownloadStatus | None] = mapped_column(String(16), nullable=True)
    format: Mapped[VideoFormat | None] = mapped_column(String(8), nullable=True)
    category: Mapped[str | None] = mapped_column(String(64), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    view_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(String), nullable=False, server_default="{}"
    )
    channel_id: Mapped[int | None] = mapped_column(
        ForeignKey("channels.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    channel: Mapped["Channel | None"] = relationship(back_populates="videos")

    # Deleting a video deletes its watch records too; without this the ORM sets their video_id to NULL,
    # which the column does not allow, and the deletion fails.
    watched_by: Mapped[list["WatchedVideo"]] = relationship(
        back_populates="video",
        lazy="selectin",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return f"<Video id={self.id} video_id={self.video_id!r}>"
