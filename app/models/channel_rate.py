"""ORM model for the rate that each user gives to each channel, for each kind of video."""

from sqlalchemy import Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.checks import one_of


class ChannelRate(Base):
    """The score from 0 to 1 of a channel for a user, for one format: long videos or Shorts.

    Saved when the user closes a video. The two formats are scored apart (see ``rate_service``),
    so the feed of each format uses only its own rates.
    """

    __tablename__ = "channel_rates"
    __table_args__ = (one_of("format", ("video", "short")),)

    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    channel_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("channels.id", ondelete="CASCADE"),
        primary_key=True,
    )
    #: ``video`` or ``short``, as in ``Video.format``.
    format: Mapped[str] = mapped_column(String(8), primary_key=True, server_default="video")
    rate: Mapped[float] = mapped_column(Float, nullable=False)

    def __repr__(self) -> str:
        return (
            f"<ChannelRate user_id={self.user_id} channel_id={self.channel_id} "
            f"format={self.format} rate={self.rate}>"
        )
