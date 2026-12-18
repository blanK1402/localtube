"""User endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.auth import CurrentUser, require_admin, require_self_or_admin
from app.api.lookup import account_error, found
from app.core.database import get_db
from app.core.errors import ApiError, CodedError
from app.models.user import User
from app.models.video_reaction import DISLIKE, LIKE
from app.schemas.channel import ChannelRead
from app.schemas.common import Message
from app.schemas.user import (
    PictureFileRead,
    UserCreate,
    UserDetail,
    UserRead,
    UserUpdate,
)
from app.schemas.video import VideoRead
from app.services import asset_service, auth_service, feed_service, user_service
from app.services.user_service import LastAdminError

# Users reach only their own account (see require_self_or_admin); the routes that touch every
# account are marked admin-only below.
router = APIRouter(prefix="/users", tags=["users"], dependencies=[Depends(require_self_or_admin)])

DbSession = Annotated[Session, Depends(get_db)]


def _cached_avatar(avatar: str | None) -> str | None:
    """A picture given as an online address is downloaded into the cache first, so the account
    keeps it even if the site goes away. Other values (empty, or under /cache) stay as they are."""
    if avatar is None or not asset_service.is_remote_address(avatar):
        return avatar
    try:
        return asset_service.cache_remote_picture(avatar)
    except ValueError as exc:
        raise ApiError.from_error(422, exc) from None


@router.post(
    "",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user",
    dependencies=[Depends(require_admin)],
)
def create_user(payload: UserCreate, db: DbSession) -> UserRead:
    """Creates a new account with its password and role. Administrators only."""
    try:
        user = user_service.create_user(
            db,
            name=payload.name,
            avatar=_cached_avatar(payload.avatar),
            role=payload.role,
            password_hash=auth_service.hash_password(payload.password),
        )
    except CodedError as exc:
        raise account_error(exc) from None
    return UserRead.model_validate(user)


@router.post(
    "/picture-upload",
    response_model=PictureFileRead,
    summary="Upload a picture from the browser as an account picture",
)
def upload_picture(
    file: Annotated[UploadFile, File(description="A JPEG, PNG or WebP picture, 5 MB at most.")],
) -> PictureFileRead:
    """Keeps a picture sent from the browser (a phone's gallery or camera too) in the cache, and
    returns its path for the account. Its type is read from its content, not from its name."""
    # One byte more than allowed is enough to know it is too large, without reading all of it.
    data = file.file.read(asset_service.MAX_PICTURE_BYTES + 1)
    try:
        avatar = asset_service.save_uploaded_picture(data)
    except ValueError as exc:
        raise ApiError.from_error(422, exc) from None
    return PictureFileRead(avatar=avatar)


@router.patch("/{user_id}", response_model=UserRead, summary="Update an account")
def update_user(user_id: int, payload: UserUpdate, db: DbSession, current: CurrentUser) -> UserRead:
    """Changes an account. Any account can change its own picture; the name, the role and the
    password are for administrators. A name cannot be cleared, the last administrator stays one,
    and nobody changes their own role (an administrator who demoted themselves would lose access)."""
    changes = payload.model_dump(exclude_unset=True)
    admin_fields = changes.keys() & {"name", "role", "password"}
    if admin_fields and not current.is_admin:
        raise ApiError(status.HTTP_403_FORBIDDEN, "admin_only")
    if ("name" in changes and changes["name"] is None) or ("role" in changes and changes["role"] is None):
        raise ApiError(422, "name_role_null")
    if "role" in changes and user_id == current.id and changes["role"] != current.role:
        raise ApiError(status.HTTP_409_CONFLICT, "cannot_change_own_role")
    if "avatar" in changes:
        changes["avatar"] = _cached_avatar(changes["avatar"])
    if "password" in changes:
        password = changes.pop("password")
        if password is None:
            raise ApiError(422, "password_null")
        changes["password_hash"] = auth_service.hash_password(password)
    try:
        user = found(user_service.update_user(db, user_id, changes), "user_not_found")
    except LastAdminError:
        raise ApiError(status.HTTP_409_CONFLICT, "last_admin") from None
    except CodedError as exc:
        raise account_error(exc) from None
    return UserRead.model_validate(user)


@router.get("", response_model=list[UserRead], summary="List users", dependencies=[Depends(require_admin)])
def list_users(
    db: DbSession,
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[UserRead]:
    """Lists the registered users with pagination. Administrators only."""
    users = user_service.list_users(db, skip=skip, limit=limit)
    return [UserRead.model_validate(user) for user in users]


@router.get("/{user_id}", response_model=UserDetail, summary="Get a user")
def read_user(user_id: int, db: DbSession) -> UserDetail:
    """Returns a user with its likes, dislikes and followed channels."""
    user = found(user_service.get_user(db, user_id), "user_not_found")
    return _to_detail(user)


@router.post("/{user_id}/likes/{video_id}", response_model=UserDetail, summary="Like a video")
def like_video(user_id: int, video_id: int, db: DbSession) -> UserDetail:
    """Marks a video as liked by a user, removing it from the disliked list."""
    user = found(user_service.like_video(db, user_id, video_id), "user_or_video_not_found")
    return _to_detail(user)


@router.delete(
    "/{user_id}/likes/{video_id}",
    response_model=UserDetail,
    summary="Remove a like",
)
def unlike_video(user_id: int, video_id: int, db: DbSession) -> UserDetail:
    """Removes the like of a video for a user."""
    user = found(user_service.unlike_video(db, user_id, video_id), "user_or_video_not_found")
    return _to_detail(user)


@router.post(
    "/{user_id}/dislikes/{video_id}",
    response_model=UserDetail,
    summary="Dislike a video",
)
def dislike_video(user_id: int, video_id: int, db: DbSession) -> UserDetail:
    """Marks a video as disliked by a user, removing it from the liked list."""
    user = found(user_service.dislike_video(db, user_id, video_id), "user_or_video_not_found")
    return _to_detail(user)


@router.delete(
    "/{user_id}/dislikes/{video_id}",
    response_model=UserDetail,
    summary="Remove a dislike",
)
def undislike_video(user_id: int, video_id: int, db: DbSession) -> UserDetail:
    """Removes the dislike of a video for a user."""
    user = found(user_service.undislike_video(db, user_id, video_id), "user_or_video_not_found")
    return _to_detail(user)


@router.post(
    "/{user_id}/follows/{channel_id}",
    response_model=UserDetail,
    summary="Follow a channel",
)
def follow_channel(user_id: int, channel_id: int, db: DbSession) -> UserDetail:
    """Makes a user follow a channel."""
    user = found(
        user_service.follow_channel(db, user_id, channel_id),
        "user_or_channel_not_found",
    )
    return _to_detail(user)


@router.delete(
    "/{user_id}/follows/{channel_id}",
    response_model=UserDetail,
    summary="Unfollow a channel",
)
def unfollow_channel(user_id: int, channel_id: int, db: DbSession) -> UserDetail:
    """Makes a user stop following a channel."""
    user = found(
        user_service.unfollow_channel(db, user_id, channel_id),
        "user_or_channel_not_found",
    )
    return _to_detail(user)


@router.get(
    "/{user_id}/likes",
    response_model=list[VideoRead],
    summary="List the videos a user likes",
)
def list_liked_videos(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[VideoRead]:
    """Returns the videos a user likes, with their channel, in the same shape as the feed."""
    _require_user(db, user_id)
    rows = user_service.list_reaction_videos(db, user_id, reactionKind='like', limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]

@router.get(
    "/{user_id}/dislikes",
    response_model=list[VideoRead],
    summary="List the videos a user dislikes",
)
def list_disliked_videos(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[VideoRead]:
    """Returns the videos a user dislikes, with their channel, in the same shape as the feed."""
    _require_user(db, user_id)
    rows = user_service.list_reaction_videos(db, user_id, reactionKind='dislike', limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]

@router.get(
    "/{user_id}/watches",
    response_model=list[VideoRead],
    summary="List the videos a user watched",
)
def list_watched_videos(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[VideoRead]:
    """Returns the videos a user watched, with their channel, in the same shape as the feed."""
    _require_user(db, user_id)
    rows = user_service.list_watched_videos(db, user_id, limit=limit)
    return [feed_service.to_video_read(video, channel) for video, channel in rows]


@router.get(
    "/{user_id}/follows",
    response_model=list[ChannelRead],
    summary="List the channels a user follows",
)
def list_followed_channels(
    user_id: int,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[ChannelRead]:
    """Returns the channels a user follows."""
    _require_user(db, user_id)
    channels = user_service.list_followed_channels(db, user_id, limit=limit)
    return [ChannelRead.model_validate(channel) for channel in channels]


@router.delete(
    "/{user_id}",
    response_model=Message,
    summary="Delete a user",
    dependencies=[Depends(require_admin)],
)
def delete_user(user_id: int, db: DbSession) -> Message:
    """Deletes a user. Administrators only; the last administrator cannot be deleted."""
    try:
        deleted = user_service.delete_user(db, user_id)
    except LastAdminError:
        raise ApiError(status.HTTP_409_CONFLICT, "last_admin") from None
    if not deleted:
        raise ApiError(404, "user_not_found")
    return Message(message="User deleted")



def _require_user(db: Session, user_id: int) -> None:
    """Answers 404 when the user does not exist."""
    found(user_service.get_user(db, user_id), "user_not_found")


def _to_detail(user: User) -> UserDetail:
    """Builds the detailed payload of a user."""
    detail = UserDetail.model_validate(user)
    detail.liked_video_ids = [r.video_id for r in user.reactions if r.reaction == LIKE]
    detail.disliked_video_ids = [r.video_id for r in user.reactions if r.reaction == DISLIKE]
    detail.followed_channel_ids = [channel.id for channel in user.followed_channels]
    return detail
