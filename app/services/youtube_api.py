"""Client for the YouTube Data API v3. Only public data, so an API key is enough."""

import itertools
import logging
import re
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.config import settings
from app.models.video import VideoFormat
from app.services.batching import chunked

logger = logging.getLogger(__name__)

BASE_URL = "https://www.googleapis.com/youtube/v3"

#: Maximum number of items the API returns in a single call.
PAGE_SIZE = 50
REQUEST_TIMEOUT_SECONDS = 10.0
#: Crop of the channel banners: the band the web shows (1060x175), not the whole image.
BANNER_SIZE = "=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj"

_DURATION_RE = re.compile(
    r"^P(?:(?P<days>\d+)D)?T(?:(?P<hours>\d+)H)?(?:(?P<minutes>\d+)M)?(?:(?P<seconds>\d+)S)?$"
)


class YouTubeApiError(RuntimeError):
    """Raised when the YouTube Data API returns an error."""

    def __init__(self, message: str, *, status_code: int = 0) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(slots=True)
class ChannelInfo:
    """Data of a YouTube channel."""

    channel_id: str
    title: str
    description: str | None = None
    url: str | None = None
    uploads_playlist_id: str | None = None
    subscriber_count: int | None = None
    video_count: int | None = None
    channel_avatar: str | None = None
    channel_banner: str | None = None


@dataclass(slots=True)
class VideoInfo:
    """Data of a YouTube video."""

    video_id: str
    title: str
    url: str
    description: str | None = None
    channel_id: str | None = None
    channel_title: str | None = None
    duration_seconds: int | None = None
    published_at: str | None = None
    thumbnail_url: str | None = None
    view_count: int | None = None
    like_count: int | None = None
    category_id: int | None = None
    category: str | None = None
    tags: list[str] = field(default_factory=list)
    format: VideoFormat | None = None


class YouTubeClient:
    """Thin wrapper around the YouTube Data API v3 endpoints."""

    def __init__(self, api_key: str | None = None) -> None:
        self.api_key = api_key if api_key is not None else settings.youtube_api_key
        self._category_names: dict[int, str] | None = None

    def _params(self, params: dict[str, Any]) -> dict[str, Any]:
        """Adds the API key to the query parameters."""
        if not self.api_key:
            raise YouTubeApiError("No API key configured (YOUTUBE_API_KEY)")
        return {**params, "key": self.api_key}

    def _get(self, endpoint: str, params: dict[str, Any]) -> dict[str, Any]:
        """GET request against the API. Returns the JSON body."""
        url = f"{BASE_URL}/{endpoint}"
        try:
            response = httpx.get(
                url,
                params=self._params(params),
                headers={"Accept": "application/json"},
                timeout=REQUEST_TIMEOUT_SECONDS,
            )
        except httpx.HTTPError as exc:
            raise YouTubeApiError(f"Request to {endpoint} failed: {exc}") from exc

        if response.status_code != 200:
            body: dict[str, Any] = {}
            try:
                body = response.json()
            except ValueError:
                pass
            error = body.get("error", {})
            message = error.get("message", response.text)
            raise YouTubeApiError(
                f"YouTube API error on {endpoint}: {message}",
                status_code=response.status_code,
            )

        return response.json()

    def _paginate(self, endpoint: str, params: dict[str, Any]) -> Iterator[dict[str, Any]]:
        """Yields every item of a paginated endpoint."""
        page_token: str | None = None
        while True:
            page_params = {**params, "maxResults": PAGE_SIZE}
            if page_token:
                page_params["pageToken"] = page_token

            page = self._get(endpoint, page_params)
            yield from page.get("items", [])
            page_token = page.get("nextPageToken")
            if not page_token:
                break

    def get_channels(self, channel_ids: list[str]) -> list[ChannelInfo]:
        if not channel_ids:
            return []

        found: dict[str, ChannelInfo] = {}
        for batch in chunked(channel_ids, PAGE_SIZE):
            page = self._get(
                "channels",
                {"part": "snippet,contentDetails,statistics,brandingSettings", "id": ",".join(batch)},
            )
            for item in page.get("items", []):
                snippet = item.get("snippet", {})
                details = item.get("contentDetails", {})
                stats = item.get("statistics", {})
                banner = item.get("brandingSettings", {}).get("image", {}).get("bannerExternalUrl")
                channel_id = item.get("id") or ""
                found[channel_id] = ChannelInfo(
                    channel_id=channel_id,
                    title=snippet.get("title") or "",
                    description=snippet.get("description"),
                    url=snippet.get("customUrl") or f"https://www.youtube.com/channel/{channel_id}",
                    uploads_playlist_id=details.get("relatedPlaylists", {}).get("uploads"),
                    subscriber_count=_to_int(stats.get("subscriberCount")),
                    video_count=_to_int(stats.get("videoCount")),
                    channel_avatar=_best_thumbnail(snippet.get("thumbnails", {})),
                    channel_banner=f"{banner}{BANNER_SIZE}" if banner else None,
                )

        return [found[channel_id] for channel_id in channel_ids if channel_id in found]

    def channel_id_for_handle(self, handle: str) -> str | None:
        """Channel id of an @handle, such as ``@name``. Costs one unit. None if no channel has it."""
        response = self._get("channels", {"part": "id", "forHandle": handle})
        items = response.get("items", [])
        return items[0].get("id") if items else None

    def _get_uploads_playlist_id(self, channel_id: str) -> str | None:
        response = self._get(
            "channels",
            {"part": "contentDetails", "id": channel_id},
        )
        items = response.get("items", [])
        if not items:
            return None
        return (
            items[0]
            .get("contentDetails", {})
            .get("relatedPlaylists", {})
            .get("uploads")
        )

    def get_channel_uploads(
        self,
        channel_id: str,
        *,
        limit: int = 50,
    ) -> list[VideoInfo]:
        """Latest uploads of a channel, each with its format from the channel's Shorts or long lists.

        Those lists (``UUSH`` and ``UULF``) are undocumented, so they are read as playlists.
        """
        uploads_playlist_id = self._get_uploads_playlist_id(channel_id)
        if not uploads_playlist_id:
            raise YouTubeApiError(
                f"Could not find uploads playlist for channel: {channel_id}"
            )
        videos = self.get_playlist_videos(uploads_playlist_id, limit=limit)

        shorts_ids = self._listed_video_ids("UUSH" + channel_id[2:], limit)
        long_ids = self._listed_video_ids("UULF" + channel_id[2:], limit)
        for video in videos:
            if video.video_id in shorts_ids:
                video.format = VideoFormat.SHORT
            elif video.video_id in long_ids:
                video.format = VideoFormat.VIDEO
        return videos

    def _listed_video_ids(self, playlist_id: str, limit: int) -> set[str]:
        """Ids of the first ``limit`` videos of a playlist. Empty if it cannot be read."""
        ids: set[str] = set()
        items = self._paginate(
            "playlistItems",
            {"part": "contentDetails", "playlistId": playlist_id},
        )
        try:
            for item in itertools.islice(items, limit):
                video_id = item.get("contentDetails", {}).get("videoId")
                if video_id:
                    ids.add(video_id)
        except YouTubeApiError as exc:
            logger.warning("Could not read the playlist %s: %s", playlist_id, exc)
        return ids

    def get_playlist_videos(
        self,
        playlist_id: str,
        *,
        limit: int = 50,
    ) -> list[VideoInfo]:
        """Videos of a playlist, such as an uploads playlist."""
        videos: list[VideoInfo] = []
        for item in self._paginate(
            "playlistItems",
            {"part": "snippet,contentDetails", "playlistId": playlist_id},
        ):
            snippet = item.get("snippet", {})
            video_id = snippet.get("resourceId", {}).get("videoId")
            if not video_id:
                continue
            videos.append(
                VideoInfo(
                    video_id=video_id,
                    title=snippet.get("title") or video_id,
                    url=f"https://www.youtube.com/watch?v={video_id}",
                    description=snippet.get("description"),
                    channel_id=snippet.get("videoOwnerChannelId") or snippet.get("channelId"),
                    channel_title=snippet.get("videoOwnerChannelTitle")
                    or snippet.get("channelTitle"),
                    published_at=snippet.get("publishedAt"),
                    thumbnail_url=_best_thumbnail(snippet.get("thumbnails", {})),
                )
            )
            if len(videos) >= limit:
                break

        self._fill_details(videos)
        return videos

    def category_names(self) -> dict[int, str]:
        """Names of the video categories, in Spanish. Fetched once per client."""
        if self._category_names is None:
            response = self._get(
                "videoCategories",
                {"part": "snippet", "regionCode": "US", "hl": "es"},
            )
            self._category_names = {
                int(item["id"]): item.get("snippet", {}).get("title", "")
                for item in response.get("items", [])
            }
        return self._category_names

    def fill_details(self, videos: list[VideoInfo]) -> None:
        """Fills the duration, category and tags of videos read elsewhere (one unit per 50 videos)."""
        self._fill_details(videos)

    def _fill_details(self, videos: list[VideoInfo]) -> None:
        """Fills the duration, category and tags of the videos from their full data."""
        if not videos:
            return

        for batch in chunked(videos, PAGE_SIZE):
            page = self._get(
                "videos",
                {
                    "part": "contentDetails,snippet",
                    "id": ",".join(video.video_id for video in batch),
                },
            )
            items = {item.get("id"): item for item in page.get("items", [])}
            for video in batch:
                item = items.get(video.video_id, {})
                video.duration_seconds = parse_duration(
                    item.get("contentDetails", {}).get("duration")
                )
                video.category_id = _to_int(item.get("snippet", {}).get("categoryId"))
                if video.category_id is not None:
                    video.category = self.category_names().get(video.category_id)
                video.tags = list(item.get("snippet", {}).get("tags", []))


def parse_duration(duration: str | None) -> int | None:
    if not duration:
        return None

    match = _DURATION_RE.match(duration)
    if not match:
        return None

    parts = {key: int(value) for key, value in match.groupdict().items() if value}
    total = (
        parts.get("days", 0) * 86400
        + parts.get("hours", 0) * 3600
        + parts.get("minutes", 0) * 60
        + parts.get("seconds", 0)
    )
    return total or None


def _to_int(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _best_thumbnail(thumbnails: dict[str, Any]) -> str | None:
    if not thumbnails:
        return None
    for key in ("maxres", "standard", "high", "medium", "default"):
        if key in thumbnails:
            return thumbnails[key].get("url")
    return None
