"""Subtitles from OpenSubtitles: what the search returns and what a download asks for."""

from typing import Literal

from pydantic import BaseModel, Field

#: Where a downloaded video comes from: YouTube or a local folder.
SubtitleSource = Literal["yt"]

#: One language code, as OpenSubtitles writes them: `es`, `en`, `pt-br`.
LANGUAGE_CODE = r"[a-z]{2,3}(?:-[a-z0-9]{2,8})?"
#: A comma-separated list of language codes, as the search takes them.
LANGUAGE_LIST = rf"^{LANGUAGE_CODE}(?:,{LANGUAGE_CODE})*$"


class OpenSubtitlesStatusRead(BaseModel):
    configured: bool


class OpenSubtitlesSettingsRead(BaseModel):
    """What the settings page shows: the three values in use (the saved ones, else the environment's).
    Administrators only; the page shows them as plain text."""

    api_key: str | None = None
    username: str | None = None
    password: str | None = None


class OpenSubtitlesSettingsWrite(BaseModel):
    """Fields to change. A field left out keeps its saved value; an empty one clears it."""

    api_key: str | None = Field(default=None, max_length=200)
    username: str | None = Field(default=None, max_length=200)
    password: str | None = Field(default=None, max_length=200)


class SubtitleResultRead(BaseModel):
    file_id: int
    language: str
    release: str | None = None
    file_name: str | None = None
    downloads: int
    rating: float | None = None
    hearing_impaired: bool
    from_trusted: bool
    machine_translated: bool
    #: True when the subtitle was made for this exact file (the same release).
    moviehash_match: bool


class SubtitleDownloadWrite(BaseModel):
    file_id: int = Field(gt=0)
    language: str = Field(pattern=rf"^{LANGUAGE_CODE}$")
    #: Replace a subtitle of this language already saved beside the video.
    replace: bool = False


class SubtitleDownloadRead(BaseModel):
    file_name: str
    language: str
    #: Downloads the account has left for today, as the service reports them.
    remaining: int | None = None
    #: False when ffsubsync could not move the subtitle to the video; the file is the original.
    synced: bool = True
