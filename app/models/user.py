"""ORM model for the users table."""

from typing import TYPE_CHECKING

from sqlalchemy import Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.checks import one_of

if TYPE_CHECKING:
    from app.models.channel import Channel
    from app.models.video_reaction import VideoReaction
    from app.models.watched_video import WatchedVideo


#: Administrators manage everything: the accounts, the downloads, the settings and what is deleted.
ROLE_ADMIN = "admin"
#: Users only watch.
ROLE_USER = "user"
ROLES = (ROLE_ADMIN, ROLE_USER)


class User(Base):
    """A user of the platform."""

    __tablename__ = "users"
    #: Two accounts cannot have the same name, whatever its capital letters.
    __table_args__ = (one_of("role", ROLES), Index("uq_users_name_lower", text("lower(name)"), unique=True))

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    #: A picture: a cached path under /cache, or an address. Column ``avatar_url``.
    avatar: Mapped[str | None] = mapped_column("avatar_url", Text, nullable=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default=ROLE_USER)
    #: Argon2 hash of the password. None: the account has no password yet.
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)

    reactions: Mapped[list["VideoReaction"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    followed_channels: Mapped[list["Channel"]] = relationship(
        secondary="user_follows",
        back_populates="followers",
        lazy="selectin",
    )
    watched_video_links: Mapped[list["WatchedVideo"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def has_password(self) -> bool:
        """Whether the account has a password, so it can be signed in with one."""
        return self.password_hash is not None

    @property
    def is_admin(self) -> bool:
        """Whether the account is an administrator, who may do everything."""
        return self.role == ROLE_ADMIN

    def __repr__(self) -> str:
        return f"<User id={self.id} name={self.name!r}>"
