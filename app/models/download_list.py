"""ORM model for a download list: a name and the channels it presets for a download."""

from typing import TYPE_CHECKING

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.associations import download_list_channels

if TYPE_CHECKING:
    from app.models.channel import Channel


class DownloadList(Base):
    """A named set of channels. Choosing the list in the download picks its channels at once."""

    __tablename__ = "download_lists"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)

    channels: Mapped[list["Channel"]] = relationship(
        secondary=download_list_channels,
        lazy="selectin",
        order_by="Channel.name",
    )

    def __repr__(self) -> str:
        return f"<DownloadList id={self.id} name={self.name!r}>"
