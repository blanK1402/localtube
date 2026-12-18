"""Errors the API answers with a `code`, in English and in Spanish.

The text of each code is in `app/core/messages.py`. A response is
`{"detail": <English>, "code": <code>, "messages": {"en": ..., "es": ...}}`: the front end shows the
one of its language. Values a message needs (`{name}`) are passed as `params`.
"""

from typing import Any

from fastapi import HTTPException

from app.core.messages import MESSAGES


def render(code: str, params: dict[str, Any]) -> dict[str, str]:
    """The message of a code in each language, with its params filled in. An unknown code is a bug: it raises."""
    english, spanish = MESSAGES[code]
    return {"en": english.format(**params), "es": spanish.format(**params)}


class CodedError(Exception):
    """A failure of a service. `str(error)` is the English message; `code` and `params` give the other language."""

    def __init__(self, code: str, **params: Any) -> None:
        self.code = code
        self.params = params
        self.messages = render(code, params)
        super().__init__(self.messages["en"])


class InvalidValue(CodedError, ValueError):
    """A value the user gave that cannot be used."""


class ApiError(HTTPException):
    """An HTTP error with a code from the catalog."""

    def __init__(
        self, status_code: int, code: str, *, headers: dict[str, str] | None = None, **params: Any
    ) -> None:
        self.code = code
        self.messages = render(code, params)
        super().__init__(status_code=status_code, detail=self.messages["en"], headers=headers)

    @classmethod
    def from_error(cls, status_code: int, error: Exception) -> "ApiError":
        """The HTTP form of a service failure: its own code and params, or the plain text of any other error."""
        if isinstance(error, CodedError):
            return cls(status_code, error.code, **error.params)
        return cls(status_code, "error", message=str(error))
