"""Progress of the running downloads, kept in memory and lost on restart."""

import threading
from typing import Any

_lock = threading.Lock()
_progress: dict[int, dict[str, Any]] = {}


def get_progress() -> list[dict[str, Any]]:
    """Progress of every download running in this process."""
    with _lock:
        return [{"id": video_pk, **values} for video_pk, values in _progress.items()]


def _whole(value: Any) -> int | None:
    """yt-dlp gives byte counts and seconds as floats (estimates); the API sends whole numbers."""
    return None if value is None else round(value)


def record_progress(video_pk: int, event: dict[str, Any]) -> None:
    """Keeps the bytes, speed and remaining time that yt-dlp reports."""
    with _lock:
        _progress[video_pk] = {
            "downloaded_bytes": _whole(event.get("downloaded_bytes")),
            "total_bytes": _whole(event.get("total_bytes") or event.get("total_bytes_estimate")),
            "speed": event.get("speed"),
            "eta": _whole(event.get("eta")),
        }


def clear_progress(video_pk: int) -> None:
    with _lock:
        _progress.pop(video_pk, None)
