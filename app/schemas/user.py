"""Schemas for the User entity, its accounts and its sign-in."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

#: Shortest password an account can have.
PASSWORD_MIN_LENGTH = 6
PASSWORD_MAX_LENGTH = 128
#: ``admin`` may do everything, ``user`` only watches.
Role = Literal["admin", "user"]


class UserCreate(BaseModel):
    """Payload used by an administrator to create an account."""

    name: str = Field(min_length=1, max_length=128, examples=["Roger"])
    avatar: str | None = Field(default=None, max_length=512, examples=["/cache/avatars/UC.jpg"])
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    role: Role = "user"


class UserUpdate(BaseModel):
    """Fields of an account to change. Only the sent fields change. An account can change its
    own picture; the name, the role and the password are for administrators."""

    name: str | None = Field(default=None, min_length=1, max_length=128, examples=["Roger"])
    avatar: str | None = Field(default=None, max_length=512)
    role: Role | None = None
    password: str | None = Field(default=None, min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class UserRead(BaseModel):
    """Response payload holding a user."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    avatar: str | None = None
    role: Role
    has_password: bool = False


class UserDetail(UserRead):
    """Response payload holding a user with its likes and follows."""

    liked_video_ids: list[int] = Field(default_factory=list)
    disliked_video_ids: list[int] = Field(default_factory=list)
    followed_channel_ids: list[int] = Field(default_factory=list)


class AccountRead(BaseModel):
    """An account as the sign-in screen shows it: no role, no password, only whether it has one."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    avatar: str | None = None
    has_password: bool = False


class SetupRequest(BaseModel):
    """The first account, an administrator, created before anyone signs in."""

    name: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class RegisterRequest(BaseModel):
    """A new account of the user role, created by the person who will use it."""

    name: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class ProvisionRequest(BaseModel):
    """An account of any role made with the provisioning key, or reset to this password and role."""

    name: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    role: Role


class LoginRequest(BaseModel):
    """Sign-in to an account with its password."""

    user_id: int
    password: str = Field(max_length=PASSWORD_MAX_LENGTH)


class SetPasswordRequest(BaseModel):
    """First password of an account that has none yet."""

    user_id: int
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)


class AuthRead(BaseModel):
    """A signed-in account: the token to send with every request, and the account."""

    token: str
    user: UserRead


class PictureFileRead(BaseModel):
    """Where the uploaded picture is, under ``/cache`` of the API."""

    avatar: str = Field(examples=["/cache/avatars/users/3f2a.jpg"])
