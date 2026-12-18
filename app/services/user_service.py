"""Users: likes, dislikes and followed channels."""

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import CodedError, InvalidValue
from app.models.channel import Channel
from app.models.user import ROLE_ADMIN, User
from app.models.video import Video, VideoFormat, not_deleted
from app.models.video_reaction import DISLIKE, LIKE, ReactionKind, VideoReaction
from app.models.watched_video import WatchedVideo
from app.services.watch_service import (
    FINISHED_PROGRESS,
    MAX_CONTINUE_PROGRESS,
    MIN_CONTINUE_PROGRESS,
)


class LastAdminError(Exception):
    """The change would leave no administrator: at least one account must stay an admin."""


class AccountNameTaken(CodedError):
    """Another account already has this name (capital letters and the spaces around it do not count)."""

    def __init__(self, name: str) -> None:
        super().__init__("account_name_taken", name=name)


def _clean_name(name: str) -> str:
    """The name without the spaces around it. An account cannot be nameless."""
    name = name.strip()
    if not name:
        raise InvalidValue("name_empty")
    return name


def name_taken(db: Session, name: str, except_id: int | None = None) -> bool:
    """Whether an account other than ``except_id`` has this name, whatever its capital letters."""
    query = select(User.id).where(func.lower(User.name) == name.strip().lower())
    if except_id is not None:
        query = query.where(User.id != except_id)
    return db.execute(query).first() is not None


def find_by_name(db: Session, name: str) -> User | None:
    """The account with this name, whatever its capital letters."""
    return db.scalar(select(User).where(func.lower(User.name) == name.strip().lower()))


def create_user(
    db: Session,
    *,
    name: str,
    role: str,
    password_hash: str | None,
    avatar: str | None = None,
) -> User:
    """Creates a new user. Raises ``AccountNameTaken`` if the name is in use."""
    name = _clean_name(name)
    if name_taken(db, name):
        raise AccountNameTaken(name)
    user = User(name=name, avatar=avatar, role=role, password_hash=password_hash)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Another request took the name between the check and the save: the index in the database says so.
        db.rollback()
        raise AccountNameTaken(name) from None
    db.refresh(user)
    return user


def count_users(db: Session) -> int:
    """How many accounts exist."""
    return db.scalar(select(func.count(User.id))) or 0


def update_user(db: Session, user_id: int, changes: dict[str, str | None]) -> User | None:
    """Sets the given fields of a user. Returns ``None`` if it did not exist.

    Raises ``LastAdminError`` when the change would demote or leave no administrator, and
    ``AccountNameTaken`` when the new name is in use.
    """
    user = db.get(User, user_id)
    if user is None:
        return None
    if changes.get("name") is not None:
        changes = {**changes, "name": _clean_name(str(changes["name"]))}
        if name_taken(db, str(changes["name"]), except_id=user_id):
            raise AccountNameTaken(str(changes["name"]))
    if user.role == ROLE_ADMIN and changes.get("role") not in (None, ROLE_ADMIN):
        _require_another_admin(db, user)
    for field, value in changes.items():
        setattr(user, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AccountNameTaken(str(changes.get("name"))) from None
    db.refresh(user)
    return user


def get_user(db: Session, user_id: int) -> User | None:
    """Returns a user by its id."""
    return db.get(User, user_id)


def list_users(db: Session, *, skip: int = 0, limit: int = 100) -> list[User]:
    """Lists the users with pagination."""
    stmt = select(User).order_by(User.id.desc()).offset(skip).limit(limit)
    return list(db.execute(stmt).scalars().all())

def list_reaction_videos(
    db: Session,
    user_id: int,
    *,
    reactionKind: ReactionKind,
    limit: int | None = 100,
) -> list[tuple[Video, Channel]]:
    """Videos the user reacted to with ``reactionKind``, with their channel. ``limit=None``: all."""
    stmt = (
        select(Video, Channel)
        .join(VideoReaction, VideoReaction.video_id == Video.id)
        .join(Channel, Video.channel_id == Channel.id)
        .where(VideoReaction.user_id == user_id, VideoReaction.reaction == reactionKind, not_deleted())
        .order_by(Video.id.desc())
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    return [(video, channel) for video, channel in db.execute(stmt).all()]

def list_watched_videos(
        db: Session,
        user_id: int,
        *,
        limit: int | None = 100
) -> list[tuple[Video, Channel]]:
    """Videos the user watched, with their channel. ``limit=None``: all."""
    stmt = (
        select(Video, Channel)
        .join(Channel)
        .join(WatchedVideo)
        .where(
            (Video.id == WatchedVideo.video_id) &
            (WatchedVideo.user_id == user_id) &
            not_deleted()
            )
        .order_by(Video.id.desc())
    )
    if limit is not None:
        stmt = stmt.limit(limit)

    return [(video, channel) for video, channel in db.execute(stmt).all()]

def list_watch_again(
    db: Session,
    user_id: int,
    *,
    limit: int = 20,
) -> list[tuple[Video, Channel | None]]:
    """Long videos the user watched to the end (see ``FINISHED_PROGRESS``). Most recent first."""
    stmt = (
        select(Video, Channel)
        .join(WatchedVideo, WatchedVideo.video_id == Video.id)
        .outerjoin(Channel, Video.channel_id == Channel.id)
        .where(
            WatchedVideo.user_id == user_id,
            not_deleted(),
            Video.format == VideoFormat.VIDEO,
            Video.duration > 0,
            or_(
                WatchedVideo.last_position >= FINISHED_PROGRESS * Video.duration,
                WatchedVideo.watched_seconds >= FINISHED_PROGRESS * Video.duration,
            ),
        )
        .order_by(WatchedVideo.last_reported_at.desc().nulls_last())
        .limit(limit)
    )
    return [(video, channel) for video, channel in db.execute(stmt).all()]


def list_continue_watching(
    db: Session,
    user_id: int,
    *,
    limit: int = 20,
) -> list[tuple[Video, Channel | None]]:
    """Long videos left in progress, past the first fifth and before the end. Most recent first."""
    stmt = (
        select(Video, Channel)
        .join(WatchedVideo, WatchedVideo.video_id == Video.id)
        .outerjoin(Channel, Video.channel_id == Channel.id)
        .where(
            WatchedVideo.user_id == user_id,
            not_deleted(),
            Video.format == VideoFormat.VIDEO,
            Video.duration > 0,
            WatchedVideo.last_position > MIN_CONTINUE_PROGRESS * Video.duration,
            WatchedVideo.last_position < MAX_CONTINUE_PROGRESS * Video.duration,
        )
        .order_by(WatchedVideo.last_reported_at.desc().nulls_last())
        .limit(limit)
    )
    return [(video, channel) for video, channel in db.execute(stmt).all()]


def list_followed_channels(db: Session, user_id: int, *, limit: int = 100) -> list[Channel]:
    """Lists the channels a user follows, most recently stored first."""
    stmt = (
        select(Channel)
        .join(Channel.followers)
        .where(User.id == user_id)
        .order_by(Channel.id.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def is_following_channel(db: Session, user_id: int, channel_id: int) -> bool:
    """Whether the user follows a channel. ``channel_id`` is the database id."""
    stmt = (
        select(Channel.id)
        .join(Channel.followers)
        .where(User.id == user_id, Channel.id == channel_id)
        .limit(1)
    )
    return db.scalars(stmt).first() is not None


def like_video(db: Session, user_id: int, video_id: int) -> User | None:
    """Marks a video as liked by a user, replacing a previous dislike."""
    return _set_reaction(db, user_id, video_id, LIKE)


def unlike_video(db: Session, user_id: int, video_id: int) -> User | None:
    """Removes the like of a video for a user. A dislike is kept."""
    return _clear_reaction(db, user_id, video_id, LIKE)


def dislike_video(db: Session, user_id: int, video_id: int) -> User | None:
    """Marks a video as disliked by a user, replacing a previous like."""
    return _set_reaction(db, user_id, video_id, DISLIKE)


def undislike_video(db: Session, user_id: int, video_id: int) -> User | None:
    """Removes the dislike of a video for a user. A like is kept."""
    return _clear_reaction(db, user_id, video_id, DISLIKE)


def _set_reaction(db: Session, user_id: int, video_id: int, reaction: ReactionKind) -> User | None:
    """Stores the reaction of a user to a video, creating or replacing its row."""
    user = db.get(User, user_id)
    video = db.get(Video, video_id)
    if user is None or video is None:
        return None

    row = db.get(VideoReaction, (user_id, video_id))
    if row is None:
        db.add(VideoReaction(user_id=user_id, video_id=video_id, reaction=reaction))
    else:
        row.reaction = reaction
    _ensure_watched(db, user_id, video_id)

    db.commit()
    db.refresh(user)
    return user


def _ensure_watched(db: Session, user_id: int, video_id: int) -> None:
    """A reacted video counts as watched: creates its watch record if it has none."""
    stmt = select(WatchedVideo.id).where(
        WatchedVideo.user_id == user_id,
        WatchedVideo.video_id == video_id,
    )
    if db.execute(stmt).scalar_one_or_none() is None:
        db.add(WatchedVideo(user_id=user_id, video_id=video_id, watched_seconds=0))


def _clear_reaction(db: Session, user_id: int, video_id: int, reaction: ReactionKind) -> User | None:
    """Removes the reaction of a user to a video only if it matches ``reaction``."""
    user = db.get(User, user_id)
    video = db.get(Video, video_id)
    if user is None or video is None:
        return None

    row = db.get(VideoReaction, (user_id, video_id))
    if row is not None and row.reaction == reaction:
        db.delete(row)

    db.commit()
    db.refresh(user)
    return user


def follow_channel(db: Session, user_id: int, channel_id: int) -> User | None:
    """Makes a user follow a channel."""
    user = db.get(User, user_id)
    channel = db.get(Channel, channel_id)
    if user is None or channel is None:
        return None

    _add(user.followed_channels, channel)

    db.commit()
    db.refresh(user)
    return user


def unfollow_channel(db: Session, user_id: int, channel_id: int) -> User | None:
    """Makes a user stop following a channel."""
    user = db.get(User, user_id)
    channel = db.get(Channel, channel_id)
    if user is None or channel is None:
        return None

    _remove(user.followed_channels, channel)

    db.commit()
    db.refresh(user)
    return user


def delete_user(db: Session, user_id: int) -> bool:
    """Deletes a user. Returns ``False`` if it did not exist. Raises ``LastAdminError`` for the last admin."""
    user = db.get(User, user_id)
    if user is None:
        return False
    if user.role == ROLE_ADMIN:
        _require_another_admin(db, user)
    db.delete(user)
    db.commit()
    return True


def _require_another_admin(db: Session, user: User) -> None:
    """Raises ``LastAdminError`` unless another account is an administrator besides ``user``."""
    stmt = select(func.count(User.id)).where(User.role == ROLE_ADMIN, User.id != user.id)
    if (db.scalar(stmt) or 0) == 0:
        raise LastAdminError


def _add(items: list, item: object) -> None:
    """Adds an item to a relationship list if it is not already there."""
    if item not in items:
        items.append(item)


def _remove(items: list, item: object) -> None:
    """Removes an item from a relationship list if present."""
    if item in items:
        items.remove(item)
