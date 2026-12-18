"""OpenSubtitles: search the subtitles of a downloaded video and save one beside its file."""

from dataclasses import asdict
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from subs_kit import SubsError
from subs_kit.opensubtitles import save, sync, target_beside

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ApiError
from app.schemas.opensubtitles import (
    LANGUAGE_LIST,
    OpenSubtitlesSettingsRead,
    OpenSubtitlesSettingsWrite,
    OpenSubtitlesStatusRead,
    SubtitleDownloadRead,
    SubtitleDownloadWrite,
    SubtitleResultRead,
    SubtitleSource,
)
from app.services import app_settings, subtitle_library, subtitles
from app.services.subtitle_library import LibraryItem

router = APIRouter(prefix="/opensubtitles", tags=["opensubtitles"])

DbSession = Annotated[Session, Depends(get_db)]
LanguagesQuery = Annotated[
    str,
    Query(
        pattern=LANGUAGE_LIST, max_length=64, description="Language codes, comma separated: es,en"
    ),
]


@router.get(
    "/status",
    response_model=OpenSubtitlesStatusRead,
    summary="Whether the OpenSubtitles key is set",
)
def read_status() -> OpenSubtitlesStatusRead:
    return OpenSubtitlesStatusRead(configured=subtitles.client.configured())


@router.get("/settings", response_model=OpenSubtitlesSettingsRead, summary="OpenSubtitles settings")
def read_settings() -> OpenSubtitlesSettingsRead:
    return _settings_read()


@router.put(
    "/settings",
    response_model=OpenSubtitlesSettingsRead,
    summary="Change the OpenSubtitles settings",
)
def write_settings(payload: OpenSubtitlesSettingsWrite) -> OpenSubtitlesSettingsRead:
    """Saves the fields that were sent. An empty value clears the saved one, so the environment's
    value (if any) applies again. A changed account signs in again on the next download."""
    fields = {
        "api_key": app_settings.OPENSUBTITLES_API_KEY,
        "username": app_settings.OPENSUBTITLES_USERNAME,
        "password": app_settings.OPENSUBTITLES_PASSWORD,
    }
    for name, key in fields.items():
        if name in payload.model_fields_set:
            value = (getattr(payload, name) or "").strip()
            app_settings.put(key, value or None)
    subtitles.client.forget_token()
    return _settings_read()


def _settings_read() -> OpenSubtitlesSettingsRead:
    return OpenSubtitlesSettingsRead(
        api_key=subtitles.api_key(),
        username=subtitles.username(),
        password=subtitles.password(),
    )


@router.get(
    "/{source}/{item_id}/search",
    response_model=list[SubtitleResultRead],
    summary="Subtitles of a downloaded video",
)
def search_subtitles(
    source: SubtitleSource,
    item_id: int,
    db: DbSession,
    languages: LanguagesQuery = settings.subtitle_langs,
) -> list[SubtitleResultRead]:
    """The subtitles in the given languages: the same release first, then the ones for the title."""
    item = _found(db, source, item_id)
    try:
        hits = subtitles.client.search(path=item.path, title=item.title, languages=languages)
    except SubsError as exc:
        raise _refused(exc) from exc
    return [SubtitleResultRead(**asdict(hit)) for hit in hits]


@router.post(
    "/{source}/{item_id}/download",
    response_model=SubtitleDownloadRead,
    summary="Save a subtitle beside a downloaded video",
)
def download_subtitle(
    source: SubtitleSource,
    item_id: int,
    payload: SubtitleDownloadWrite,
    db: DbSession,
) -> SubtitleDownloadRead:
    """Saves the subtitle as `<video name>.<language>.srt`, where the app reads the subtitles.

    A subtitle of that language already there is kept unless `replace` is set. The check comes
    first, so a refused save does not use a download of the account.
    """
    item = _found(db, source, item_id)
    target = target_beside(item.path, payload.language)
    if target.exists() and not payload.replace:
        raise ApiError(409, "subtitle_exists", name=target.name)
    try:
        content, remaining = subtitles.client.fetch(payload.file_id)
    except SubsError as exc:
        raise _refused(exc) from exc
    # The subtitle is moved to the video's timing; when that fails the original text is kept.
    synced = sync(item.path, content)
    try:
        save(target, synced if synced is not None else content)
    except OSError as exc:
        raise ApiError(500, "subtitle_save_failed", error=str(exc)) from exc
    return SubtitleDownloadRead(
        file_name=target.name,
        language=payload.language,
        remaining=remaining,
        synced=synced is not None,
    )


def _found(db: Session, source: SubtitleSource, item_id: int) -> LibraryItem:
    item = subtitle_library.find(db, source, item_id)
    if item is None:
        raise ApiError(404, "video_not_downloaded")
    return item


def _refused(exc: SubsError) -> ApiError:
    """The status the app answers with: 503 when not set up, 429 when the account is out of
    downloads, 502 for any other refusal or failure of the service."""
    if exc.status_code == 503:
        return ApiError(503, exc.code, **exc.params)
    if exc.status_code in (406, 429):
        return ApiError(429, "opensubtitles_limit")
    return ApiError(502, exc.code, **exc.params)
