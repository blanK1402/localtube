"""Options of the YouTube downloads that the settings page edits: the browser whose cookies are
used, and the quality a download gets when the request does not name one."""

from dataclasses import dataclass

from app.core.errors import InvalidValue
from app.services import app_settings
from app.services.ytdlp_options import MAX_QUALITY

#: Browsers yt-dlp can read the cookies of. A profile can follow, as in ``chrome:Default``.
COOKIE_BROWSERS: tuple[str, ...] = (
    "brave",
    "chrome",
    "chromium",
    "edge",
    "firefox",
    "opera",
    "safari",
    "vivaldi",
    "whale",
)
#: Lowest and highest video height a download can ask for (the same limits as the requests).
QUALITY_MIN = 144
QUALITY_MAX = MAX_QUALITY
#: Used until a default is saved: the highest quality the app downloads.
#: Quality of a download when the settings have none saved: kept at 360 whatever the maximum is.
FALLBACK_QUALITY = 360
_MAX_PROFILE = 64
#: Downloads that run at once: how many until a number is saved, and the lowest and highest allowed.
DEFAULT_WORKERS = 3
WORKERS_MIN = 1
WORKERS_MAX = 8
#: Highest speed limit that can be saved, in KB/s (about 1 GB/s). 0 is no limit.
SPEED_LIMIT_MAX = 1_000_000


class InvalidOption(InvalidValue):
    """The value is not allowed."""


@dataclass(frozen=True)
class DownloadOptions:
    #: Browser, optionally with a profile, whose cookies yt-dlp uses. None: no cookies.
    cookies_from_browser: str | None
    default_quality: int
    #: Downloads that run at the same time; the others wait in the queue.
    workers: int
    #: Speed of each download in KB/s. 0: no limit.
    speed_limit: int


def workers() -> int:
    """Downloads that run at the same time."""
    saved = app_settings.get_int(app_settings.DOWNLOADS_WORKERS, DEFAULT_WORKERS)
    return max(WORKERS_MIN, min(WORKERS_MAX, saved))


def speed_limit() -> int:
    """Speed of each download in KB/s; 0 is no limit."""
    return max(0, app_settings.get_int(app_settings.DOWNLOADS_SPEED_LIMIT, 0))


def default_quality() -> int:
    """The quality of a download that does not name one."""
    stored = app_settings.get_cached(app_settings.DOWNLOADS_DEFAULT_QUALITY)
    return int(stored) if stored else FALLBACK_QUALITY


def read() -> DownloadOptions:
    return DownloadOptions(
        cookies_from_browser=app_settings.cookies_from_browser(),
        default_quality=default_quality(),
        workers=workers(),
        speed_limit=speed_limit(),
    )


def parse_cookies(value: str) -> str:
    """The browser and profile, checked: ``edge``, or ``chrome:Default``.

    Raises ``InvalidOption`` when the browser is unknown or the profile is not valid.
    """
    text = value.strip()
    browser, _, profile = text.partition(":")
    browser = browser.strip().lower()
    profile = profile.strip()
    if browser not in COOKIE_BROWSERS:
        raise InvalidOption("browser_invalid", browsers=", ".join(COOKIE_BROWSERS))
    if len(profile) > _MAX_PROFILE or any(char.isspace() for char in profile):
        raise InvalidOption("profile_invalid")
    return f"{browser}:{profile}" if profile else browser


def save_cookies_from_browser(value: str | None) -> DownloadOptions:
    """Saves the browser whose cookies are used. None or empty uses no cookies."""
    stored = "" if not value or not value.strip() else parse_cookies(value)
    app_settings.put(app_settings.DOWNLOADS_COOKIES_FROM_BROWSER, stored)
    return read()


def save_default_quality(height: int) -> DownloadOptions:
    if not QUALITY_MIN <= height <= QUALITY_MAX:
        raise InvalidOption("quality_range", lowest=QUALITY_MIN, highest=QUALITY_MAX)
    app_settings.put(app_settings.DOWNLOADS_DEFAULT_QUALITY, str(height))
    return read()


def save_workers(count: int) -> DownloadOptions:
    """Saves how many downloads run at once."""
    if not WORKERS_MIN <= count <= WORKERS_MAX:
        raise InvalidOption("workers_range", lowest=WORKERS_MIN, highest=WORKERS_MAX)
    app_settings.put(app_settings.DOWNLOADS_WORKERS, str(count))
    return read()


def save_speed_limit(kbps: int) -> DownloadOptions:
    """Saves the speed of each download in KB/s. 0 removes the limit."""
    if not 0 <= kbps <= SPEED_LIMIT_MAX:
        raise InvalidOption("speed_limit_range", highest=SPEED_LIMIT_MAX)
    app_settings.put(app_settings.DOWNLOADS_SPEED_LIMIT, str(kbps))
    return read()
