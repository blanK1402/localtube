"""Passwords and sign-in tokens of the accounts.

Passwords are stored as Argon2 hashes. A token is a signed JWT with the account id, valid for
``TOKEN_DAYS``. It also carries a fingerprint of the password hash, so changing a password signs
out every token issued before it. The signing key is created once and kept in ``app_settings``.
"""

import datetime as dt
import hashlib
import secrets

import jwt
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from app.models.user import User
from app.services import app_settings

TOKEN_DAYS = 30
_ALGORITHM = "HS256"
_SECRET_KEY = "auth.secret"
_hasher = PasswordHash.recommended()
_secret: str | None = None


def hash_password(password: str) -> str:
    """The stored form of a password."""
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Whether the password matches the stored hash. An account without a hash never matches."""
    if password_hash is None:
        return False
    try:
        return _hasher.verify(password, password_hash)
    except ValueError:
        # A stored value that is not a known hash: treated as a wrong password.
        return False


def _signing_key() -> str:
    """The key that signs the tokens: created on first use, then the same for every start."""
    global _secret
    if _secret is None:
        stored = app_settings.get(_SECRET_KEY)
        if not stored:
            stored = secrets.token_urlsafe(48)
            app_settings.put(_SECRET_KEY, stored)
        _secret = stored
    return _secret


def _fingerprint(user: User) -> str:
    """A short digest of the password hash: it changes when the password does."""
    return hashlib.sha256((user.password_hash or "").encode("utf-8")).hexdigest()[:16]


def issue_token(user: User) -> str:
    """A token that signs the account in."""
    now = dt.datetime.now(dt.UTC)
    claims = {
        "sub": str(user.id),
        "pw": _fingerprint(user),
        "iat": now,
        "exp": now + dt.timedelta(days=TOKEN_DAYS),
    }
    return jwt.encode(claims, _signing_key(), algorithm=_ALGORITHM)


def user_from_token(db: Session, token: str) -> User | None:
    """The account a token belongs to, or None when the token is invalid, expired or revoked."""
    try:
        claims = jwt.decode(token, _signing_key(), algorithms=[_ALGORITHM])
        user = db.get(User, int(claims["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    if user is None or claims.get("pw") != _fingerprint(user):
        return None
    return user
