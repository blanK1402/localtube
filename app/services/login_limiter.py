"""Limit of failed sign-in attempts per account. Kept in memory: a restart clears it.

Every FAILURES_PER_LOCK wrong passwords lock the account for LOCK_S. A right password clears the count.
"""

import threading
import time
from dataclasses import dataclass

FAILURES_PER_LOCK = 3
LOCK_S = 3 * 60
FORGET_AFTER_S = 24 * 60 * 60  # failures this old no longer count


@dataclass
class _State:
    failures: int = 0  # wrong passwords since the last lock
    locked_until: float = 0.0
    last_failure: float = 0.0


_lock = threading.Lock()
_states: dict[int, _State] = {}


def retry_after(user_id: int) -> int:
    """Seconds left of the lock on this account, 0 if it can try."""
    with _lock:
        state = _states.get(user_id)
        if state is None:
            return 0
        left = state.locked_until - time.monotonic()
        return int(left) + 1 if left > 0 else 0


def record_failure(user_id: int) -> None:
    """Counts a wrong password and locks the account at FAILURES_PER_LOCK of them."""
    now = time.monotonic()
    with _lock:
        state = _states.setdefault(user_id, _State())
        if state.last_failure and now - state.last_failure > FORGET_AFTER_S:
            state.failures = 0
        state.last_failure = now
        state.failures += 1
        if state.failures >= FAILURES_PER_LOCK:
            state.locked_until = now + LOCK_S
            state.failures = 0


def record_success(user_id: int) -> None:
    with _lock:
        _states.pop(user_id, None)
