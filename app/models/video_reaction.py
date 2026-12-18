"""ORM model for the likes and dislikes of the users on the videos."""

from typing import TYPE_CHECKING, Literal, get_args

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.checks import one_of

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.video import Video

LIKE = "like"
DISLIKE = "dislike"
ReactionKind = Literal["like", "dislike"]


class VideoReaction(Base):
    """A like or a dislike of a user on a video. No row means no reaction."""

    __tablename__ = "user_video_reactions"
    __table_args__ = (one_of("reaction", get_args(ReactionKind)),)

    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    video_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("videos.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    reaction: Mapped[ReactionKind] = mapped_column(String(8), nullable=False)

    user: Mapped["User"] = relationship(back_populates="reactions")
    video: Mapped["Video"] = relationship()

    def __repr__(self) -> str:
        return (
            f"<VideoReaction user_id={self.user_id} "
            f"video_id={self.video_id} reaction={self.reaction!r}>"
        )
