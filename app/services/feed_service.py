"""Video listings: the stored videos, filtered and sorted, and the user's feed."""

import hashlib
import math
import random
from collections import Counter
from collections.abc import Mapping
from dataclasses import replace
from typing import Any

from sqlalchemy import Select, and_, case, exists, func, literal, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from app.models.associations import user_follows
from app.models.channel import Channel
from app.models.channel_rate import ChannelRate
from app.models.video import Video, VideoFormat, not_deleted
from app.models.video_reaction import DISLIKE, LIKE, VideoReaction
from app.models.watched_video import WatchedVideo
from app.schemas.video import VideoFilters, VideoRead
from app.services.rate_service import (
    channels_with_data,
    user_default_rate,
    video_score,
)
from app.services.search_query import SearchDuration, query_words
from app.services.watch_service import FINISHED_PROGRESS, MIN_CONTINUE_PROGRESS


def _matching(filters: VideoFilters, words: list[str]) -> Select[Any]:
    """Stored videos matching the filters, with their channel, unordered.

    Each word must appear in the title or the channel name, ignoring case and accents.
    """
    stmt = select(Video, Channel).outerjoin(Channel, Video.channel_id == Channel.id).where(not_deleted())

    if filters.formats is not None:
        stmt = stmt.where(Video.format.in_(filters.formats))
    if filters.channel_id is not None:
        stmt = stmt.where(Video.channel_id == filters.channel_id)
    if filters.channel_youtube_id is not None:
        stmt = stmt.where(Channel.channel_id == filters.channel_youtube_id)
    if filters.category:
        stmt = stmt.where(Video.category == filters.category)
    if filters.tag:
        stmt = stmt.where(Video.tags.contains([filters.tag]))

    if filters.status == "ready":
        stmt = stmt.where(Video.download_status == "ready")
    elif filters.status == "downloaded":
        stmt = stmt.where(Video.download_status.is_not(None))

    if filters.unwatched_by is not None:
        watched = exists().where(
            WatchedVideo.user_id == filters.unwatched_by,
            WatchedVideo.video_id == Video.id,
        )
        stmt = stmt.where(~watched)

    if filters.followed_by is not None:
        followed = exists().where(
            user_follows.c.user_id == filters.followed_by,
            user_follows.c.channel_id == Video.channel_id,
        )
        stmt = stmt.where(followed)

    # Every word must be in the title or in the channel name (not just one of them).
    for word in words:
        stmt = stmt.where(
            or_(
                *(
                    func.immutable_unaccent(column).ilike(_contains(word), escape="\\")
                    for column in (Video.title, Channel.name)
                )
            )
        )

    length = _duration_filter(filters.duration)
    if length is not None:
        stmt = stmt.where(length)

    return stmt


def list_videos(
    db: Session, filters: VideoFilters, *, skip: int, limit: int
) -> list[tuple[Video, Channel | None]]:
    """One page of the videos matching the filters, with their channel."""
    words = query_words(filters.q)
    seed = filters.seed if filters.seed is not None else random.getrandbits(31)
    stmt = _matching(filters, words).order_by(*_sort(filters.sort, words, seed)).offset(skip).limit(limit)
    return [(video, channel) for video, channel in db.execute(stmt).all()]


#: Weight of a video without a channel (its rate is 0): it can still come up, rarely. Channels
#: rated under the minimum below are not weighted at all: they are left out.
MIN_FEED_WEIGHT = 0.01
#: Channels rated under this do not show in the feed at all.
MIN_FEED_CHANNEL_RATE = 0.03


def list_feed(
    db: Session,
    user_id: int,
    filters: VideoFilters,
    kind: VideoFormat,
    *,
    skip: int,
    limit: int,
) -> list[tuple[Video, Channel | None]]:
    """One page of the user's feed of one kind of video, weighted at random by that kind's rates.

    Only videos of ``kind`` are listed, and only their channel rates order them: the rates of
    long videos and of Shorts are apart (see ``rate_service``). The sort and the watched filter
    are set here, so ``filters`` ignores them.
    """
    feed_filters = replace(filters, formats=[kind], sort="random", unwatched_by=None)
    seed = feed_filters.seed if feed_filters.seed is not None else random.getrandbits(31)
    left_out = _left_out_of_feed(db, user_id)
    rows = [
        row
        for row in db.execute(_matching(feed_filters, query_words(feed_filters.q))).all()
        if row[0].id not in left_out
    ]
    # Only channels the user has data on use their stored rate. Any other channel gets the user's
    # default (their average over the channels with data), computed now, so it follows their data.
    with_data = channels_with_data(db, user_id, kind)
    rates: dict[int, float] = {
        channel_id: rate
        for channel_id, rate in db.execute(
            select(ChannelRate.channel_id, ChannelRate.rate).where(
                ChannelRate.user_id == user_id,
                ChannelRate.format == kind.value,
            )
        ).all()
        if channel_id in with_data
    }
    expected = user_default_rate(db, user_id, kind, with_data)
    # A channel rated under the minimum does not show in the feed. The rate is the one that orders
    # the feed (a channel without data has the user's default). Videos without a channel stay.
    rows = [
        row
        for row in rows
        if row[1] is None or rates.get(row[1].id, expected) >= MIN_FEED_CHANNEL_RATE
    ]
    # Each channel's videos share its rate: a channel with many videos is not shown more often.
    per_channel = Counter(row[1].id for row in rows if row[1] is not None)
    ranked = sorted(
        rows,
        key=lambda row: _feed_key(row[0], row[1], rates, seed, expected, per_channel),
    )
    return [(video, channel) for video, channel in ranked[skip : skip + limit]]


def _left_out_of_feed(db: Session, user_id: int) -> set[int]:
    """Videos the feed leaves out.

    A dislike always leaves the video out. A like leaves it out once the video is started (see
    ``MIN_CONTINUE_PROGRESS``), so a video liked at the start does not vanish from both the feed
    and "continue watching". A video watched to the end leaves the feed (see ``FINISHED_PROGRESS``).

    A video is past a share when its saved position or the time seen of it reaches that share.
    """
    disliked = set(
        db.scalars(
            select(VideoReaction.video_id).where(
                VideoReaction.user_id == user_id, VideoReaction.reaction == DISLIKE
            )
        ).all()
    )
    liked = set(
        db.scalars(
            select(VideoReaction.video_id).where(
                VideoReaction.user_id == user_id, VideoReaction.reaction == LIKE
            )
        ).all()
    )
    started = _reached_share(db, user_id, MIN_CONTINUE_PROGRESS)
    finished = _reached_share(db, user_id, FINISHED_PROGRESS)
    return disliked | finished | (liked & started)


def _reached_share(db: Session, user_id: int, share: float) -> set[int]:
    """Videos of the user whose saved position or time seen reaches ``share`` of their duration."""
    return set(
        db.scalars(
            select(WatchedVideo.video_id)
            .join(Video, Video.id == WatchedVideo.video_id)
            .where(
                WatchedVideo.user_id == user_id,
                Video.duration > 0,
                or_(
                    Video.format == 'short',
                    WatchedVideo.last_position >= share * Video.duration,
                    WatchedVideo.watched_seconds >= share * Video.duration,
                ),
            )
        ).all()
    )


def _feed_key(
    video: Video,
    channel: Channel | None,
    rates: dict[int, float],
    seed: int,
    expected: float,
    per_channel: Mapping[int, int],
) -> float:
    """Feed sort key: an exponential draw over the video's weight. The lowest comes first.

    A video's weight is its channel's rate split among the channel's videos in the feed, so the
    weights of one channel add up to its rate.
    ``expected`` is the rate of a channel without data. A video without a channel gets
    ``MIN_FEED_WEIGHT``.
    """
    if channel is None:
        weight = MIN_FEED_WEIGHT
    else:
        # The video's score (``video_score``), split among the channel's videos in the feed.
        score = video_score(rates.get(channel.id, expected))
        weight = score / per_channel[channel.id]
    return -math.log(_uniform(seed, video.id)) / weight


def _uniform(seed: int, video_id: int) -> float:
    """A fixed number in (0, 1) for this seed and video."""
    digest = hashlib.md5(f"{seed}:{video_id}".encode()).hexdigest()
    return (int(digest[:13], 16) + 1) / (16**13 + 1)


def _escape_like(text: str) -> str:
    """Escapes LIKE wildcards so the text is matched literally."""
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _contains(word: str) -> str:
    """LIKE pattern matching any text that contains ``word``."""
    return f"%{_escape_like(word)}%"


def _relevance(words: list[str]) -> ColumnElement[int]:
    """Relevance score: 2 per word in the title, 1 per word in the channel name."""
    score: ColumnElement[int] = literal(0)
    for word in words:
        pattern = _contains(word)
        score = score + case(
            (func.immutable_unaccent(Video.title).ilike(pattern, escape="\\"), 2),
            else_=0,
        )
        score = score + case(
            (func.immutable_unaccent(Channel.name).ilike(pattern, escape="\\"), 1),
            else_=0,
        )
    return score


#: Duration bounds in seconds, as on YouTube.
_SHORT_MAX_SECONDS = 4 * 60
_MEDIUM_MAX_SECONDS = 20 * 60


def _sort(sort: str, words: list[str], seed: int) -> list[ColumnElement[Any]]:
    """Order of a listing. Ties fall back to the stored order."""
    if sort == "date":
        return [Video.published_at.desc().nulls_last(), Video.id.desc()]
    if sort == "views":
        return [Video.view_count.desc().nulls_last(), Video.id.desc()]
    if sort == "relevance" and words:
        return [_relevance(words).desc(), Video.id.desc()]
    if sort == "random":
        return [func.md5(Video.video_id + str(seed)).asc(), Video.id.asc()]
    return [Video.id.desc()]


def _duration_filter(duration: SearchDuration) -> ColumnElement[bool] | None:
    """Condition on the video length, or None for any length."""
    if duration == "short":
        return Video.duration < _SHORT_MAX_SECONDS
    if duration == "medium":
        return and_(
            Video.duration >= _SHORT_MAX_SECONDS,
            Video.duration <= _MEDIUM_MAX_SECONDS,
        )
    if duration == "long":
        return Video.duration > _MEDIUM_MAX_SECONDS
    return None


def to_video_read(video: Video, channel: Channel | None) -> VideoRead:
    """Payload of a video, with its channel when it still has one."""
    return VideoRead(
        id=video.id,
        video_id=video.video_id,
        title=video.title,
        url=video.url,
        channel_pk=channel.id if channel else None,
        channel_id=channel.channel_id if channel else None,
        channel_title=channel.name if channel else None,
        channel_avatar=channel.channel_avatar if channel else None,
        published_at=video.published_at.isoformat() if video.published_at else None,
        duration_seconds=video.duration,
        format=video.format or VideoFormat.VIDEO,
        category=video.category,
        view_count=video.view_count,
        tags=list(video.tags),
        location=video.location,
        download_status=video.download_status,
    )
