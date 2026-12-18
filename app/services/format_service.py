"""Detects whether a video is a YouTube Short.

The channel's Shorts and long-videos lists decide first. Otherwise the duration decides, and
only the lengths in between are checked on the Shorts URL (200 for a Short, a redirect for
any other video).
"""

import logging

import httpx

from app.models.video import VideoFormat

logger = logging.getLogger(__name__)

#: Up to this length a video is a Short, without asking YouTube.
SURELY_SHORT_MAX_SECONDS = 60
#: Shorts are at most three minutes long: longer videos are never Shorts.
POSSIBLY_SHORT_MAX_SECONDS = 180
TIMEOUT_SECONDS = 15.0


def detect_format(
    video_id: str,
    duration_seconds: int | None,
    listed: VideoFormat | None = None,
) -> VideoFormat | None:
    """Format of the video, or ``None`` if it could not be checked. ``listed`` wins when given."""
    if listed is not None:
        return listed
    if duration_seconds is not None:
        if duration_seconds <= SURELY_SHORT_MAX_SECONDS:
            return VideoFormat.SHORT
        if duration_seconds > POSSIBLY_SHORT_MAX_SECONDS:
            return VideoFormat.VIDEO

    try:
        response = httpx.head(
            f"https://www.youtube.com/shorts/{video_id}",
            follow_redirects=False,
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        logger.warning("Could not check the format of %s: %s", video_id, exc)
        return None

    if response.status_code == 200:
        return VideoFormat.SHORT
    if response.status_code in (301, 302, 303):
        return VideoFormat.VIDEO

    logger.warning("Unexpected status %s checking the format of %s", response.status_code, video_id)
    return None
