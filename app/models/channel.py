"""ORM model for the channels table."""

from typing import TYPE_CHECKING

from sqlalchemy import Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.video import Video


class Channel(Base):
    """A YouTube channel that publishes videos."""

    __tablename__ = "channels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    channel_id: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    url: Mapped[str | None] = mapped_column(Text, nullable=True)
    #: Column ``avatar_url`` and ``banner_url``; the attributes keep the names the API uses.
    channel_avatar: Mapped[str | None] = mapped_column("avatar_url", Text, nullable=True)
    channel_banner: Mapped[str | None] = mapped_column("banner_url", Text, nullable=True)

    videos: Mapped[list["Video"]] = relationship(
        back_populates="channel",
        lazy="selectin",
    )
    followers: Mapped[list["User"]] = relationship(
        secondary="user_follows",
        back_populates="followed_channels",
        lazy="selectin",
    )

    def __repr__(self) -> str:
        return f"<Channel id={self.id} name={self.name!r}>"
