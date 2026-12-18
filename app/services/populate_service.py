"""Stores channels and videos from the YouTube Data API.

Rows are upserted by their YouTube id and never deleted in bulk, so their ids stay stable and
the user data that references them survives.
"""

import logging
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.channel import Channel
from app.models.video import Video
from app.services import asset_service, format_service
from app.services.youtube_api import ChannelInfo, VideoInfo, YouTubeClient

logger = logging.getLogger(__name__)


def refresh_channels(
    db: Session,
    client: YouTubeClient,
    *,
    channel_ids: list[str] | None = None,
) -> list[Channel]:
    """Refreshes the data of the channels (all of them when ``channel_ids`` is None).

    Name, avatar and banner are upserted from YouTube, and the avatar and banner are cached when missing.
    """
    if channel_ids is None:
        rows = list(db.execute(select(Channel.channel_id)).scalars().all())
    else:
        rows = list(channel_ids)

    channels = [_upsert_channel(db, info) for info in client.get_channels(list(rows))]
    db.commit()

    for channel in channels:
        asset_service.ensure_avatar(channel.channel_id, channel.channel_avatar)
        asset_service.ensure_banner(channel.channel_id, channel.channel_banner)
    logger.info("Refreshed %d channels", len(channels))
    return channels


def populate_latest_uploads(
    db: Session,
    client: YouTubeClient,
    channel: Channel,
    *,
    limit: int = 10,
) -> list[Video]:
    """Stores the latest uploads of one channel. Its other videos are left as they are."""
    infos = client.get_channel_uploads(channel.channel_id, limit=limit)
    videos = [_upsert_video(db, info, channel.id) for info in infos]
    db.commit()

    for video in videos:
        asset_service.ensure_thumbnail(video.video_id)

    logger.info("Stored the latest %d uploads of channel %s", len(videos), channel.channel_id)
    return videos


def store_uploads(db: Session, channel: Channel, infos: list[VideoInfo]) -> list[Video]:
    """Stores the given uploads of a channel. Its other videos are left as they are."""
    videos = [_upsert_video(db, info, channel.id) for info in infos]
    db.commit()

    for video in videos:
        asset_service.ensure_thumbnail(video.video_id)
    return videos


def _upsert_channel(db: Session, info: ChannelInfo) -> Channel:
    """Creates the channel, or updates the one with the same YouTube id."""
    channel = db.execute(
        select(Channel).where(Channel.channel_id == info.channel_id)
    ).scalar_one_or_none()

    if channel is None:
        channel = Channel(
            channel_id=info.channel_id,
            name=info.title,
            url=info.url,
            channel_avatar=info.channel_avatar,
            channel_banner=info.channel_banner,
        )
        db.add(channel)
        db.flush()
    else:
        channel.name = info.title
        channel.url = info.url
        channel.channel_avatar = info.channel_avatar
        channel.channel_banner = info.channel_banner

    return channel


def _parse_published_at(value: str | None) -> datetime | None:
    """Reads the ISO 8601 date that YouTube sends, or ``None`` if it cannot be read."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        logger.warning("Unreadable publish date from YouTube: %s", value)
        return None


def _upsert_video(db: Session, info: VideoInfo, channel_id: int) -> Video:
    """Creates the video, or updates the row with the same YouTube id. The local ``location`` is kept."""
    video = db.execute(select(Video).where(Video.video_id == info.video_id)).scalar_one_or_none()

    if video is None:
        video = Video(video_id=info.video_id, title=info.title, url=info.url)
        db.add(video)

    video.title = info.title
    video.url = info.url
    video.duration = info.duration_seconds or 0
    video.channel_id = channel_id
    video.category = info.category
    video.tags = info.tags
    video.published_at = _parse_published_at(info.published_at)
    video.view_count = info.view_count
    if video.format is None:
        video.format = format_service.detect_format(video.video_id, info.duration_seconds, info.format)
    db.flush()
    return video
