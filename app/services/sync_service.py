"""Fills the database from YouTube channels: creates or refreshes them and stores their uploads."""

import logging
import re
from urllib.parse import unquote

from sqlalchemy.orm import Session

from app.schemas.sync import ChannelSyncRead
from app.services import populate_service
from app.services.youtube_api import YouTubeApiError, YouTubeClient

logger = logging.getLogger(__name__)

#: A YouTube channel id: `UC` followed by 22 characters.
_CHANNEL_ID = re.compile(r"UC[\w-]{22}")
_CHANNEL_URL = re.compile(r"youtube\.com/channel/(UC[\w-]{22})")
#: A handle: `@name` alone, or in a `youtube.com/@name` URL (possibly with more path after it).
_HANDLE = re.compile(r"(?:^|youtube\.com/)@([^/?#\s]+)")


def channel_id_of(reference: str) -> str | None:
    """Channel id named by a reference: the id itself or a ``/channel/`` URL.

    Handles (``@name``) need an API lookup: see ``handle_of``.
    """
    value = reference.strip()
    if _CHANNEL_ID.fullmatch(value):
        return value
    match = _CHANNEL_URL.search(value)
    return match.group(1) if match else None


def handle_of(reference: str) -> str | None:
    """The ``@handle`` named by a reference, with its ``@``, or None if it names no handle."""
    match = _HANDLE.search(reference.strip())
    if not match:
        return None
    return "@" + unquote(match.group(1))


def _resolve_handles(client: YouTubeClient, references: list[str], ids: dict[str, str | None]) -> dict[str, str]:
    """Fills in `ids` for the references that are handles. Handles cost one unit each, so each is looked up once,
    however many references repeat it. Returns the error text of the handles that could not be looked up."""
    errors: dict[str, str] = {}
    resolved: dict[str, str | None] = {}
    for ref in references:
        handle = handle_of(ref) if ids[ref] is None else None
        if handle is None or handle in resolved or handle in errors:
            continue
        try:
            resolved[handle] = client.channel_id_for_handle(handle)
        except YouTubeApiError as exc:
            errors[handle] = str(exc)
    for ref in references:
        if ids[ref] is None and (handle := handle_of(ref)) in resolved:
            ids[ref] = resolved[handle]
    return errors


def _unresolved_message(reference: str, handle_errors: dict[str, str]) -> str:
    handle = handle_of(reference)
    if handle is None:
        return "Not a YouTube channel id, channel URL or @handle"
    if handle in handle_errors:
        return f"YouTube could not be reached: {handle_errors[handle]}"
    return f"No YouTube channel has the handle {handle}"


def sync_channels(
    db: Session,
    client: YouTubeClient,
    references: list[str],
    *,
    limit: int,
) -> list[ChannelSyncRead]:
    """Stores the latest uploads of each channel named by ``references``, in their order.

    A channel that fails is reported and the others still run.
    """
    ids = {ref: channel_id_of(ref) for ref in references}
    handle_errors = _resolve_handles(client, references, ids)

    known_ids = sorted({channel_id for channel_id in ids.values() if channel_id})
    channels = {}
    if known_ids:
        refreshed = populate_service.refresh_channels(db, client, channel_ids=known_ids)
        channels = {channel.channel_id: channel for channel in refreshed}

    results: list[ChannelSyncRead] = []
    for ref in references:
        channel_id = ids[ref]
        if channel_id is None:
            results.append(ChannelSyncRead(reference=ref, error=_unresolved_message(ref, handle_errors)))
            continue
        channel = channels.get(channel_id)
        if channel is None:
            results.append(ChannelSyncRead(reference=ref, channel_id=channel_id, error="Channel not found on YouTube"))
            continue
        result = ChannelSyncRead(reference=ref, channel_id=channel_id, name=channel.name)
        try:
            result.stored = len(populate_service.populate_latest_uploads(db, client, channel, limit=limit))
        except YouTubeApiError as exc:
            db.rollback()
            logger.warning("Could not sync channel %s: %s", channel_id, exc)
            result.error = str(exc)
        results.append(result)
    return results
