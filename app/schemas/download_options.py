"""Shapes of the YouTube download options on the settings page."""

from pydantic import BaseModel, Field


class DownloadOptionsRead(BaseModel):
    #: Browser, optionally with a profile (``chrome:Default``). None: no cookies.
    cookies_from_browser: str | None
    default_quality: int
    #: Downloads that run at the same time.
    workers: int
    #: Speed of each download in KB/s. 0: no limit.
    speed_limit: int


class DownloadOptionsWrite(BaseModel):
    """Only the fields sent are changed. An empty ``cookies_from_browser`` clears it."""

    cookies_from_browser: str | None = Field(default=None, max_length=100)
    default_quality: int | None = Field(default=None, ge=144, le=1080)
    # The service checks the range and answers with a message; these only keep out what is not a number.
    workers: int | None = None
    speed_limit: int | None = None
