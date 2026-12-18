"""Channels stored in the database: listing them with the user's stats, and removing them."""

from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session
from subs_kit import cache as track_cache

from app.models.associations import user_follows
from app.models.channel import Channel
from app.models.channel_rate import ChannelRate
from app.models.video import Video, VideoFormat, not_deleted
from app.models.video_reaction import LIKE, VideoReaction
from app.services import asset_service, download_location, downloader
from app.services.files import remove_file
from app.services.rate_service import channels_with_data, user_default_rate


def reset_rates_to_average(db: Session, user_id: int) -> tuple[int, float | None]:
    """Gives the channels of the user with data the same long-video rate: the average of their saved rates.

    A channel without data shows the user's default rate, which is the average of these same channels, so
    once they all hold the average, every channel of the listing shows it. Shorts rates are not touched.
    Returns how many channels were set and the average, or None when no channel has a rate to average.
    """
    with_data = channels_with_data(db, user_id, VideoFormat.VIDEO)
    rows = db.scalars(
        select(ChannelRate).where(
            ChannelRate.user_id == user_id,
            ChannelRate.format == VideoFormat.VIDEO.value,
            ChannelRate.channel_id.in_(with_data),
        )
    ).all()
    if not rows:
        return 0, None
    average = sum(row.rate for row in rows) / len(rows)
    for row in rows:
        row.rate = average
    db.commit()
    return len(rows), average


@dataclass(frozen=True)
class ChannelStats:
    """What a user has with a channel: its videos, the user's likes, rate and subscription."""

    video_count: int
    like_count: int
    #: ``None`` until the user closes a video of the channel.
    rate: float | None
    subscribed: bool
    #: The category most of the channel's long videos have; None when none has one.
    category: str | None = None


def list_channels(db: Session, user_id: int) -> list[tuple[Channel, ChannelStats]]:
    """Lists the stored channels by name, with their stats for the user."""
    stmt = (
        select(Channel, func.count(Video.id))
        .outerjoin(Video, and_(Video.channel_id == Channel.id, not_deleted()))
        .group_by(Channel.id)
        .order_by(Channel.name)
    )
    counts = db.execute(stmt).all()

    like_rows = db.execute(
        select(Video.channel_id, func.count(VideoReaction.video_id).label("likes"))
        .join(VideoReaction, VideoReaction.video_id == Video.id)
        .where(VideoReaction.user_id == user_id, VideoReaction.reaction == LIKE, not_deleted())
        .group_by(Video.channel_id)
    ).all()
    likes = {row.channel_id: row.likes for row in like_rows}
    # The listing shows the rate of long videos; the Shorts rate is only used by the Shorts feed.
    # Same rule as the feed: a channel without data shows the user's current default, not a value
    # stored when the channel was last refreshed.
    with_data = channels_with_data(db, user_id, VideoFormat.VIDEO)
    default = user_default_rate(db, user_id, VideoFormat.VIDEO, with_data)
    rate_rows = db.execute(
        select(ChannelRate.channel_id, ChannelRate.rate).where(
            ChannelRate.user_id == user_id,
            ChannelRate.format == VideoFormat.VIDEO.value,
        )
    ).all()
    rates = {row.channel_id: row.rate for row in rate_rows if row.channel_id in with_data}
    followed = set(
        db.scalars(select(user_follows.c.channel_id).where(user_follows.c.user_id == user_id)).all()
    )
    categories = channel_categories(db)

    return [
        (
            channel,
            ChannelStats(
                video_count=count,
                like_count=likes.get(channel.id, 0),
                rate=rates.get(channel.id, default),
                subscribed=channel.id in followed,
                category=categories.get(channel.id),
            ),
        )
        for channel, count in counts
    ]


def channel_categories(db: Session) -> dict[int, str]:
    """The category of each channel: the one most of its long videos have, ties sorted by name."""
    count = func.count(Video.id)
    rows = db.execute(
        select(Video.channel_id, Video.category, count.label("n"))
        .where(
            Video.format == VideoFormat.VIDEO,
            not_deleted(),
            Video.channel_id.is_not(None),
            Video.category.is_not(None),
            Video.category != "",
        )
        .group_by(Video.channel_id, Video.category)
        .order_by(Video.channel_id, count.desc(), Video.category)
    ).all()
    result: dict[int, str] = {}
    for row in rows:
        result.setdefault(row.channel_id, row.category)
    return result


def delete_channel(db: Session, channel_id: int) -> bool:
    """Deletes a channel and all its videos. ``False`` if it did not exist.

    Each video goes with its reactions and watch records, its downloaded file (and partial file),
    its copies and subtitles, and its thumbnail. A download of one of them is stopped first.
    """
    channel = db.get(Channel, channel_id)
    if channel is None:
        return False

    videos = db.scalars(select(Video).where(Video.channel_id == channel_id)).all()
    downloader.stop_for_removal([video.id for video in videos])
    paths: list[Path] = []
    for video in videos:
        location = Path(video.location) if video.location else None
        # The copies are found through the file, so they are forgotten before it goes.
        track_cache.forget(download_location.track_cache_dir(), [location])
        if location is not None:
            paths.extend([location, Path(f"{video.location}.part")])
        paths.append(asset_service.thumbnail_path(video.video_id))
        db.delete(video)
    db.delete(channel)
    db.commit()
    for path in paths:
        remove_file(path)
    return True


def delete_all_channels(db: Session) -> int:
    """Deletes every channel, as :func:`delete_channel` does. Returns how many."""
    channel_ids = list(db.scalars(select(Channel.id)).all())
    for channel_id in channel_ids:
        delete_channel(db, channel_id)
    return len(channel_ids)

