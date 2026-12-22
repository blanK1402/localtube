"""Whether the server reaches YouTube. Asked by the apps to say "sin internet": what is downloaded
still plays, but nothing new can be downloaded or looked up.

The answer is kept for ``CACHE_SECONDS``, so many open pages cost one request a minute.
"""

import threading
import time
from datetime import UTC, datetime

import httpx

#: Answers 204 with no body while YouTube is reachable.
PROBE_URL = "https://www.youtube.com/generate_204"
TIMEOUT_SECONDS = 4.0
CACHE_SECONDS = 60.0

_lock = threading.Lock()
_last: tuple[float, bool, datetime] | None = None


def internet() -> tuple[bool, datetime]:
    """Whether YouTube answered, and when that was checked."""
    global _last
    with _lock:
        if _last is not None and time.monotonic() - _last[0] < CACHE_SECONDS:
            return _last[1], _last[2]
        try:
            online = httpx.get(PROBE_URL, timeout=TIMEOUT_SECONDS).status_code < 500
        except httpx.HTTPError:
            online = False
        _last = (time.monotonic(), online, datetime.now(UTC))
        return online, _last[2]
