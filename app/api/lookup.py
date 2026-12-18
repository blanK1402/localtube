"""Helpers shared by the endpoints."""

from typing import TypeVar

from app.core.errors import ApiError, CodedError

T = TypeVar("T")


def found(value: T | None, code: str) -> T:
    """Returns the value that was looked up, or answers 404 with the error `code` when it is missing."""
    if value is None:
        raise ApiError(404, code)
    return value


def account_error(error: CodedError) -> ApiError:
    """The answer to an account name that cannot be used: 409 when another account has it, 422 when it is empty."""
    from app.services.user_service import AccountNameTaken

    return ApiError.from_error(409 if isinstance(error, AccountNameTaken) else 422, error)
