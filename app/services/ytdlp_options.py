"""Options for yt-dlp: the ones shared by every lookup, and the ones of a download."""

import logging
import shutil
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.services import app_settings

logger = logging.getLogger(__name__)

#: Output file name: id, title and extension.
OUTPUT_TEMPLATE = "%(id)s_%(title).80s.%(ext)s"

#: Heights offered for a download, in order. A download takes the best format at or below the
#: height chosen, so these are the only heights that can be asked for.
DOWNLOAD_QUALITIES = (144, 240, 360, 480, 720, 1080)
#: Highest video height offered for download.
MAX_QUALITY = max(DOWNLOAD_QUALITIES)


class YtdlpLogger:
    """Routes yt-dlp messages into the standard Python logging."""

    def debug(self, message: str) -> None:
        logger.debug("yt-dlp: %s", message)

    def info(self, message: str) -> None:
        logger.info("yt-dlp: %s", message)

    def warning(self, message: str, *, once: bool = False, only_once: bool = False) -> None:  # noqa: ARG002
        logger.warning("yt-dlp: %s", message)

    def error(self, message: str) -> None:
        logger.error("yt-dlp: %s", message)

    def stdout(self, message: str) -> None:
        logger.info("yt-dlp: %s", message)

    def stderr(self, message: str) -> None:
        logger.error("yt-dlp: %s", message)


def common_options() -> dict[str, Any]:
    """Options shared by the metadata lookups and the downloads."""
    options: dict[str, Any] = {
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "retries": settings.max_retries,
        "logger": YtdlpLogger(),
    }

    cookies = app_settings.cookies_from_browser()
    if settings.ytdlp_cookie_file:
        options["cookiefile"] = settings.ytdlp_cookie_file
    elif cookies:
        options["cookiesfrombrowser"] = (cookies,)

    if settings.proxy:
        options["proxy"] = settings.proxy

    node = shutil.which("node")
    if node:
        options["js_runtimes"] = {"node": {"path": node}}

    return options


#: Default quality of a download (the fallback). Its format prefers exactly this height, then the
#: lowest height above it, instead of the best one at or below it.
PREFERRED_QUALITY = 360


#: Keeps the audio track YouTube marks as the original one. A video that has dubbed tracks lists each
#: one in its own formats: the single-file format (18) carries a dub, and ``worst[...]`` ranks the
#: language backwards, so it lands on a dub. A video with one track has no such mark: the filter
#: matches nothing and the plain format after it is used.
ORIGINAL_AUDIO = "[format_note*=original]"


def video_format(quality: int) -> str:
    """The yt-dlp format of a video download at ``quality``.

    At ``PREFERRED_QUALITY``: exactly that height, else the lowest height above it, else the best
    at or below it. Other heights: the best at or below the height chosen. Each choice is first tried
    on the original audio track, then on any.
    """
    if quality == PREFERRED_QUALITY:
        choices = [
            f"best[height={quality}]",
            f"worst[height>{quality}]",
            f"best[height<={quality}]",
            f"best[width<={quality}]",
        ]
    else:
        choices = [f"best[height<={quality}]", f"best[width<={quality}]"]
    return "/".join([f"{choice}{ORIGINAL_AUDIO}" for choice in choices] + choices)


def download_options(
    download_dir: Path,
    *,
    quality: int,
    audio_only: bool,
    audio_kbps: int | None = None,
    progress_hook: Any,
) -> dict[str, Any]:
    """Options of a download: one file, at the requested quality or lower.

    For audio only, ``audio_kbps`` sets the bitrate; ``None`` keeps the best.
    """
    options = common_options()
    options.update(
        {
            "format": settings.audio_format if audio_only else video_format(quality),
            "outtmpl": str(download_dir / OUTPUT_TEMPLATE),
            "continuedl": True,
            "ignoreerrors": False,
            "overwrites": True,
            "progress_hooks": [progress_hook],
        }
    )

    # The limit of the settings is KB/s for each download; yt-dlp takes bytes a second.
    limit = app_settings.get_int(app_settings.DOWNLOADS_SPEED_LIMIT, 0)
    if limit > 0:
        options["ratelimit"] = limit * 1024

    if audio_only:
        options["postprocessors"] = [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": settings.audio_extension,
                "preferredquality": str(audio_kbps) if audio_kbps else "0",
            }
        ]

    if settings.write_subtitles:
        options["writesubtitles"] = True
        options["subtitleslangs"] = settings.subtitle_langs_list

    return options
