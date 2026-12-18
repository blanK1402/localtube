"""Caches thumbnails, avatars and banners in the frontend's public folder.

Files are named after their YouTube ids, so no file name is stored in the database. A file
that exists is never downloaded again.
"""

import logging
import uuid
from pathlib import Path

import httpx

from app.core.config import settings
from app.core.errors import InvalidValue

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 15.0


#: The kinds of asset and their folder in the cache.
ASSET_FOLDERS = {"thumbnail": "thumbnails", "avatar": "avatars", "banner": "banners"}


def asset_path(kind: str, asset_id: str) -> Path:
    """Local path of an asset: ``kind`` is ``thumbnail`` (a video id), ``avatar`` or ``banner`` (channel ids)."""
    return settings.asset_cache_dir / ASSET_FOLDERS[kind] / f"{asset_id}.jpg"


def thumbnail_path(video_id: str) -> Path:
    """Local path of the thumbnail of a video."""
    return asset_path("thumbnail", video_id)


def avatar_path(channel_id: str) -> Path:
    """Local path of the avatar of a channel."""
    return asset_path("avatar", channel_id)


def banner_path(channel_id: str) -> Path:
    """Local path of the banner of a channel."""
    return asset_path("banner", channel_id)


def ensure_thumbnail(video_id: str) -> bool:
    """Caches the thumbnail of a video. ``False`` if the download failed."""
    url = f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
    return _download(thumbnail_path(video_id), url)


def ensure_avatar(channel_id: str, url: str | None) -> bool:
    """Caches the avatar of a channel. ``False`` if there is no URL or the download failed."""
    if not url:
        return False
    return _download(avatar_path(channel_id), url)


def ensure_banner(channel_id: str, url: str | None) -> bool:
    """Caches the banner of a channel. ``False`` if there is no URL or the download failed."""
    if not url:
        return False
    return _download(banner_path(channel_id), url)



def _download(path: Path, url: str) -> bool:
    """Saves the content of ``url`` into ``path``, unless the file exists."""
    if path.exists():
        return True

    try:
        response = httpx.get(url, timeout=TIMEOUT_SECONDS, follow_redirects=True)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        logger.warning("Could not download %s: %s", url, exc)
        return False

    path.parent.mkdir(parents=True, exist_ok=True)
    # Write to a temporary file first, so an interrupted download never leaves a broken image.
    temporary = path.with_name(f"{path.name}.{uuid.uuid4().hex}.part")
    temporary.write_bytes(response.content)
    try:
        temporary.replace(path)
    except OSError:
        temporary.unlink(missing_ok=True)
        if not path.exists():
            raise
    return True


#: Largest picture an account may upload, in bytes.
MAX_PICTURE_BYTES = 5 * 1024 * 1024


#: Picture types of an online address that are kept, and the suffix of their file.
REMOTE_PICTURE_SUFFIXES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def is_remote_address(value: str) -> bool:
    """True for a picture given as an online address, not as a path under /cache."""
    return value.startswith(("http://", "https://"))


def cache_remote_picture(url: str) -> str:
    """Downloads a picture from an online address into the cache, as the picture of an account.

    Returns its path under ``/cache``, so the account keeps the picture even if the site goes away.
    Raises ``ValueError`` when it cannot be downloaded, is not a picture, or is too large.
    """
    try:
        with httpx.stream("GET", url, timeout=TIMEOUT_SECONDS, follow_redirects=True) as response:
            response.raise_for_status()
            kind = response.headers.get("content-type", "").split(";")[0].strip().lower()
            suffix = REMOTE_PICTURE_SUFFIXES.get(kind)
            if suffix is None:
                raise InvalidValue("picture_address_not_picture")
            data = bytearray()
            for chunk in response.iter_bytes():
                data.extend(chunk)
                if len(data) > MAX_PICTURE_BYTES:
                    raise InvalidValue("picture_too_large")
    except httpx.HTTPError as exc:
        logger.warning("Could not download the picture %s: %s", url, exc)
        raise InvalidValue("picture_download_failed") from None

    return _store_user_picture(bytes(data), suffix)


def _store_user_picture(data: bytes, suffix: str) -> str:
    """Saves a picture in the cache as an account's picture; returns its path under ``/cache``."""
    folder = settings.asset_cache_dir / ASSET_FOLDERS["avatar"] / "users"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{suffix}"
    (folder / name).write_bytes(data)
    return f"/cache/avatars/users/{name}"


def picture_suffix(data: bytes) -> str | None:
    """The suffix of a picture by its first bytes (JPEG, PNG or WebP); None for anything else. The
    name and the type a browser sends can lie; the content cannot."""
    if data.startswith(bytes.fromhex("ffd8ff")):
        return ".jpg"
    if data.startswith(bytes.fromhex("89504e470d0a1a0a")):
        return ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def save_uploaded_picture(data: bytes) -> str:
    """Keeps a picture sent from the browser as the picture of an account; returns its path under
    ``/cache``. Raises ``ValueError`` when it is too large or not a JPEG, PNG or WebP picture."""
    if len(data) > MAX_PICTURE_BYTES:
        raise InvalidValue("picture_too_large")
    suffix = picture_suffix(data)
    if suffix is None:
        raise InvalidValue("picture_file_not_picture")
    return _store_user_picture(data, suffix)

