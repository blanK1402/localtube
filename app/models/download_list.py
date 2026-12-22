"""ORM model for a download list: a name and the channels it presets for a download."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.associations import download_list_channels
from app.models.checks import one_of

if TYPE_CHECKING:
    from app.models.channel import Channel


class DownloadList(Base):
    """A named set of channels. Choosing the list in the download picks its channels at once."""

    __tablename__ = "download_lists"
    __table_args__ = (one_of("auto_kind", ["all", "video", "short"]),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    #: The server downloads by itself what the channels of this list upload (see ``auto_download_service``).
    auto_download: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=false())
    #: What it downloads: ``all``, ``video`` (long videos) or ``short``.
    auto_kind: Mapped[str] = mapped_column(String(8), nullable=False, server_default="video")
    #: Height in pixels; None takes the default quality of the settings.
    auto_quality: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: When the auto download was turned on: only uploads published after it are downloaded, never the backlog.
    auto_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    channels: Mapped[list["Channel"]] = relationship(
        secondary=download_list_channels,
        lazy="selectin",
        order_by="Channel.name",
    )

    def __repr__(self) -> str:
        return f"<DownloadList id={self.id} name={self.name!r}>"
