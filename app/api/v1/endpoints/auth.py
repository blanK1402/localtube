"""Accounts and sign-in: the list the login screen shows, the first account, passwords and tokens."""

import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.api.auth import CurrentUser
from app.api.lookup import account_error
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ApiError, CodedError
from app.models.user import ROLE_ADMIN, ROLE_USER, User
from app.schemas.user import (
    AccountRead,
    AuthRead,
    LoginRequest,
    ProvisionRequest,
    RegisterRequest,
    SetPasswordRequest,
    SetupRequest,
    UserRead,
)
from app.services import auth_service, login_limiter, user_service
from app.services.user_service import LastAdminError

router = APIRouter(prefix="/auth", tags=["auth"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/accounts", response_model=list[AccountRead], summary="Accounts to sign in to")
def list_accounts(db: DbSession) -> list[AccountRead]:
    """The accounts, for the sign-in screen. Names and pictures only, no roles."""
    users = user_service.list_users(db, limit=500)
    return [AccountRead.model_validate(user) for user in sorted(users, key=lambda user: user.id)]


@router.post(
    "/setup",
    response_model=AuthRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create the first account, an administrator",
)
def setup(payload: SetupRequest, db: DbSession) -> AuthRead:
    """Only while there are no accounts. The account created is an administrator and is signed in."""
    if user_service.count_users(db) > 0:
        raise ApiError(status.HTTP_409_CONFLICT, "accounts_exist")
    try:
        user = user_service.create_user(
            db,
            name=payload.name,
            role=ROLE_ADMIN,
            password_hash=auth_service.hash_password(payload.password),
        )
    except CodedError as exc:
        raise account_error(exc) from None
    return _signed_in(user)


@router.post(
    "/register",
    response_model=AuthRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create your own account and sign in",
)
def register(payload: RegisterRequest, db: DbSession) -> AuthRead:
    """Creates an account of the user role, with the name and password given, and signs it in.
    Only once the first account (the administrator's) exists."""
    name = payload.name.strip()
    if not name:
        raise ApiError(status.HTTP_422_UNPROCESSABLE_ENTITY, "name_empty")
    if user_service.count_users(db) == 0:
        raise ApiError(status.HTTP_409_CONFLICT, "admin_first")
    try:
        user = user_service.create_user(
            db,
            name=name,
            role=ROLE_USER,
            password_hash=auth_service.hash_password(payload.password),
        )
    except CodedError as exc:
        raise account_error(exc) from None
    return _signed_in(user)


@router.post(
    "/provision",
    response_model=AuthRead,
    summary="Create or reset an account of any role with the provisioning key",
)
def provision(
    payload: ProvisionRequest,
    db: DbSession,
    key: Annotated[str | None, Header(alias="X-Provision-Key")] = None,
) -> AuthRead:
    """For the end-to-end tests. It does not exist (404) unless `PROVISION_KEY` is set. An account
    with this name gets the role and password given; otherwise it is created. Signs it in."""
    if not settings.provision_key:
        raise ApiError(status.HTTP_404_NOT_FOUND, "not_found")
    if key is None or not hmac.compare_digest(key, settings.provision_key):
        raise ApiError(status.HTTP_403_FORBIDDEN, "wrong_provision_key")
    name = payload.name.strip()
    password_hash = auth_service.hash_password(payload.password)
    user = user_service.find_by_name(db, name)
    if user is None:
        user = user_service.create_user(db, name=name, role=payload.role, password_hash=password_hash)
    else:
        try:
            user = user_service.update_user(
                db, user.id, {"role": payload.role, "password_hash": password_hash}
            )
        except LastAdminError:
            raise ApiError(status.HTTP_409_CONFLICT, "last_admin") from None
    assert user is not None
    return _signed_in(user)


@router.post("/login", response_model=AuthRead, summary="Sign in to an account")
def login(payload: LoginRequest, db: DbSession) -> AuthRead:
    """Signs in with the password of an account. An account without a password is set one first."""
    user = user_service.get_user(db, payload.user_id)
    if user is None or not user.has_password:
        if user is not None:
            raise ApiError(status.HTTP_409_CONFLICT, "no_password_yet")
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "wrong_password")
    wait = login_limiter.retry_after(user.id)
    if wait:
        raise ApiError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "too_many_attempts",
            headers={"Retry-After": str(wait)},
            minutes=-(-wait // 60),
        )
    if not auth_service.verify_password(payload.password, user.password_hash):
        login_limiter.record_failure(user.id)
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "wrong_password")
    login_limiter.record_success(user.id)
    return _signed_in(user)


@router.post(
    "/set-password",
    response_model=AuthRead,
    summary="Give a password to an account that has none",
)
def set_password(payload: SetPasswordRequest, db: DbSession) -> AuthRead:
    """Only for an account without a password (the ones that existed before passwords). Signs it in."""
    user = user_service.get_user(db, payload.user_id)
    if user is None:
        raise ApiError(status.HTTP_404_NOT_FOUND, "user_not_found")
    if user.has_password:
        raise ApiError(status.HTTP_409_CONFLICT, "has_password")
    updated = user_service.update_user(
        db,
        user.id,
        {"password_hash": auth_service.hash_password(payload.password)},
    )
    if updated is None: 
        raise ApiError(status.HTTP_404_NOT_FOUND, "user_not_found")
    return _signed_in(updated)


@router.get("/me", response_model=UserRead, summary="The signed-in account")
def me(user: CurrentUser) -> UserRead:
    """The account of the token, so the app knows its role when it opens."""
    return UserRead.model_validate(user)


def _signed_in(user: User) -> AuthRead:
    """The token and the account, for a sign-in that just succeeded."""
    return AuthRead(token=auth_service.issue_token(user), user=UserRead.model_validate(user))
