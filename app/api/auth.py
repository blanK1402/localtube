"""Who is calling the API: the account of the sign-in token, and what each role may do."""

from typing import Annotated

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import ApiError
from app.models.user import User
from app.services import auth_service

_bearer = HTTPBearer(auto_error=False)
DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    """The signed-in account. Answers 401 without a valid token."""
    user = auth_service.user_from_token(db, credentials.credentials) if credentials else None
    if user is None:
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "sign_in_required")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(user: CurrentUser) -> User:
    """Only administrators pass. Answers 403 to users."""
    if not user.is_admin:
        raise ApiError(status.HTTP_403_FORBIDDEN, "admin_only")
    return user


def require_self_or_admin(user: CurrentUser, user_id: int | None = None) -> User:
    """Users only reach their own account: ``user_id`` (path or query) must be theirs.
    Without a ``user_id`` the endpoint decides what to check."""
    if user_id is not None and user_id != user.id and not user.is_admin:
        raise ApiError(status.HTTP_403_FORBIDDEN, "other_account")
    return user
