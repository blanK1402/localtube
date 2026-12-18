"""Folders of the app, kept in the ``app_settings`` table and not chosen from the app.

``downloads.path`` is where the YouTube downloads go, and where they play from. The first migration
adds the row, so the code has no default. To use another folder, change the row by hand and move the files there:
nothing in the app does it.
"""

from pathlib import Path

from app.services import app_settings


def _folder(key: str) -> Path:
    """The folder saved under ``key``. A missing or empty row is a broken install, not a default."""
    value = app_settings.get_cached(key)
    if not value:
        raise RuntimeError(f"The setting {key!r} has no folder: run `alembic upgrade head`")
    return Path(value)


def current_dir() -> Path:
    """Where the YouTube downloads go."""
    return _folder(app_settings.DOWNLOADS_PATH)


def ensure_dir() -> Path:
    """The download folder, created if missing. Raises ``OSError`` if it cannot be created."""
    folder = current_dir()
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def track_cache_dir() -> Path:
    """Where the copies with another audio track and the extracted subtitles are kept (subs-kit)."""
    return current_dir() / "track-cache"
