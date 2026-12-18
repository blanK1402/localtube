"""Parameters of the rate algorithm: how much each part of a channel's score weighs, and the rate
of a channel the user has no data for.

Each parameter has a default in the code. A value saved on the settings page (``app_settings``)
replaces the default. The rates saved are used by the next recalculation of a channel: a channel's
stored rate changes when the user watches or reacts to one of its videos, or when it is followed.
"""

from dataclasses import dataclass, fields
from typing import Any

from app.core.errors import InvalidValue
from app.services import app_settings


@dataclass(frozen=True)
class AlgorithmSettings:
    #: Points for following the channel.
    weight_follow: float = 1.0
    #: Points for the share of the channel's duration that was watched.
    weight_watched_seconds: float = 1.0
    #: Points for the share of the channel's watched videos that were liked.
    weight_like: float = 1.0
    #: Points taken away for the share of the channel's watched videos that were disliked.
    weight_dislike: float = 1.0
    #: Most points the watched videos give.
    watched_max: float = 3.0
    #: Points summed to reach about 63 % of ``watched_max``.
    watched_saturation: float = 3.0
    #: Rate of a new long-video channel, until the user has data on it.
    new_channel_rate_video: float | None = 0.15
    #: Rate of a new Shorts channel, until the user has data on it.
    new_channel_rate_short: float | None = 0.15


#: Limits of each parameter: (lowest, highest). A saved value outside them is refused.
LIMITS: dict[str, tuple[float, float]] = {
    "weight_follow": (0.0, 10.0),
    "weight_watched_seconds": (0.0, 10.0),
    "weight_like": (0.0, 10.0),
    "weight_dislike": (0.0, 10.0),
    "watched_max": (0.1, 10.0),
    "watched_saturation": (0.1, 100.0),
    "new_channel_rate_video": (0.0, 1.0),
    "new_channel_rate_short": (0.0, 1.0),
}

#: Parameters where an empty value means "automatic": they can be cleared.
CLEARABLE = frozenset({"new_channel_rate_video", "new_channel_rate_short"})


class InvalidAlgorithmValue(InvalidValue):
    """A value is outside its limits."""


def _key(name: str) -> str:
    return f"algorithm.{name}"


def current() -> AlgorithmSettings:
    """The parameters in use: the saved values, else the defaults. Read from the settings cache."""
    defaults = built_in_defaults()
    values: dict[str, Any] = {}
    for field in fields(AlgorithmSettings):
        stored = app_settings.get_cached(_key(field.name))
        if stored is None or stored == "":
            values[field.name] = getattr(defaults, field.name)
        else:
            values[field.name] = float(stored)
    return AlgorithmSettings(**values)


def save(name: str, value: float | None) -> AlgorithmSettings:
    """Saves one parameter. None clears it, for the parameters that allow it."""
    if name not in LIMITS:
        raise InvalidAlgorithmValue("unknown_setting", name=name)
    if value is None:
        if name not in CLEARABLE:
            raise InvalidAlgorithmValue("value_required")
        # Un-set: the default of the setting applies again.
        app_settings.put(_key(name), None)
        return current()
    lowest, highest = LIMITS[name]
    if not lowest <= value <= highest:
        raise InvalidAlgorithmValue("value_range", lowest=f"{lowest:g}", highest=f"{highest:g}")
    app_settings.put(_key(name), f"{value:.6f}")
    return current()


def built_in_defaults() -> AlgorithmSettings:
    """The built-in values, shown on the page next to each field."""
    return AlgorithmSettings()
