"""OpenSubtitles for this app: the subs-kit client, with the key and the account of the settings.

The key and the account saved in Settings win; the ones in the environment are the fallback.
"""

from subs_kit.opensubtitles import Credentials, OpenSubtitles

from app.core.config import settings
from app.services import app_settings


def _saved(key: str, fallback: str | None) -> str | None:
    return app_settings.get_cached(key) or fallback


def api_key() -> str | None:
    return _saved(app_settings.OPENSUBTITLES_API_KEY, settings.opensubtitles_api_key)


def username() -> str | None:
    return _saved(app_settings.OPENSUBTITLES_USERNAME, settings.opensubtitles_username)


def password() -> str | None:
    return _saved(app_settings.OPENSUBTITLES_PASSWORD, settings.opensubtitles_password)


def _credentials() -> Credentials:
    return Credentials(api_key=api_key(), username=username(), password=password())


client = OpenSubtitles(_credentials, user_agent=f"{settings.app_name} v{settings.app_version}")
