"""ORM models of the watch records: the progress of a user on a video."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.video import Video


class WatchProgress:
    """Columns shared by every watch record: who watched, for how long and where it was left."""

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    video_id: Mapped[int]
    watched_seconds: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    last_position: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
        server_default="0",
    )
    last_reported_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    def __repr__(self) -> str:
        return (
            f"<{type(self).__name__} user_id={self.user_id} "
            f"video_id={self.video_id} watched_seconds={self.watched_seconds}>"
        )


class WatchedVideo(WatchProgress, Base):
    """A YouTube video watched by a user."""

    __tablename__ = "watched_videos"
    __table_args__ = (UniqueConstraint("user_id", "video_id"),)

    video_id: Mapped[int] = mapped_column(
        ForeignKey("videos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    user: Mapped["User"] = relationship(back_populates="watched_video_links")
    video: Mapped["Video"] = relationship(back_populates="watched_by")
