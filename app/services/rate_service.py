"""Channel and video rates for each user, from 0 to 1.

A channel has two rates for each user, one per kind of video: long videos, and Shorts.

The feed of each kind uses its own rate, so watching Shorts never changes how long videos are
ordered, and the other way round. Kept apart from ``feed_service`` so the download and sync
services can use it without importing the feed.
"""

import math
from collections.abc import Sequence
from typing import Any

from sqlalchemy import Row, case, func, select
from sqlalchemy.orm import Session

from app.api.lookup import found
from app.models.associations import user_follows
from app.models.channel import Channel
from app.models.channel_rate import ChannelRate
from app.models.user import User
from app.models.video import Video, VideoFormat, not_deleted
from app.models.video_reaction import DISLIKE, LIKE, VideoReaction
from app.models.watched_video import WatchedVideo
from app.services import algorithm_settings, app_settings, user_service


def _with_channel(rows: Sequence[Row[Any]]) -> set[tuple[int, int]]:
    """The (user, channel) pairs of the rows, as plain tuples and without a missing channel."""
    return {(user_id, channel_id) for user_id, channel_id in rows if channel_id is not None}


#: (seconds, points): the seconds a user watched of one video, below the limit, get the points.
#: From the last limit on they get the most points (``watched_max`` in the algorithm settings). The
#: steps grow, so a little watching earns little and a lot earns much. The shape is fixed; its
#: height is the setting. The limits are on seconds watched, not on the length of the video.
WATCHED_TIERS = (
    (10, 0.10),
    (60, 0.20),
    (120, 0.35),
    (180, 0.55),
    (300, 0.82),
    (600, 1.14),
    (1200, 1.52),
    (3600, 1.95),
    (7200, 2.44),
)
#: The points of WATCHED_TIERS are for a maximum of this; a different ``watched_max`` scales them.
TIERS_REFERENCE_MAX = 3.0
#: Net likes, as a share of the watched videos, that a channel gets in practice. It only sets the
#: practical maximum rate, from which the built-in rate of a new channel is taken.
PRACTICAL_NET_REACTIONS = 0.5
#: A channel without data gets the measured average of its kind divided by this.
NO_DATA_DIVISOR = 1.5
#: Rate of a new channel when nothing is measured or configured: this part of the practical
#: maximum (``practical_max_rate``), a bit under the middle of the practical scale.
NEW_CHANNEL_DIVISOR = 2.1


def score_normalizer(a: algorithm_settings.AlgorithmSettings) -> float:
    """The most points a channel can score: the sum of the positive parts."""
    return a.weight_follow + a.watched_max + a.weight_watched_seconds + a.weight_like


def practical_max_rate(a: algorithm_settings.AlgorithmSettings) -> float:
    """Highest rate a channel gets in practice, with every other part at its best."""
    points = a.weight_follow + a.watched_max + a.weight_watched_seconds
    return (points + PRACTICAL_NET_REACTIONS * a.weight_like) / score_normalizer(a)


def expected_channel_rate(kind: VideoFormat) -> float:
    """Rate of a channel without data for one kind of video.

    In order: the rate set for new channels of that kind in the algorithm settings; else the
    measured average of the channels with data (saved by ``app.cli.expected_rates``) divided by
    ``NO_DATA_DIVISOR``; else the built-in value.
    """
    a = algorithm_settings.current()
    configured = (
        a.new_channel_rate_video if kind is VideoFormat.VIDEO else a.new_channel_rate_short
    )
    if configured is not None:
        return configured
    measured = app_settings.expected_rate(kind)
    if measured is not None:
        return measured / NO_DATA_DIVISOR
    return practical_max_rate(a) / NEW_CHANNEL_DIVISOR


def has_data(db: Session, user_id: int, channel_id: int, kind: VideoFormat) -> bool:
    """Whether the user has data on the channel for one kind: a watched or reacted video of that
    kind, or following the channel."""
    if user_service.is_following_channel(db, user_id, channel_id):
        return True
    watched = db.scalar(
        select(func.count(WatchedVideo.id))
        .join(Video, Video.id == WatchedVideo.video_id)
        .where(
            WatchedVideo.user_id == user_id,
            Video.channel_id == channel_id,
            Video.format == kind.value,
        )
    )
    reacted = db.scalar(
        select(func.count(VideoReaction.video_id))
        .join(Video, Video.id == VideoReaction.video_id)
        .where(
            VideoReaction.user_id == user_id,
            Video.channel_id == channel_id,
            Video.format == kind.value,
        )
    )
    return (watched or 0) + (reacted or 0) > 0


def measured_average_rate(db: Session, kind: VideoFormat) -> float | None:
    """Average rate of the channels with data for one kind of video, over every user.

    Only the (user, channel) pairs with data count: a channel without data has no rate to average.
    Returns None when there are none.
    """
    pairs: set[tuple[int, int]] = set()
    pairs |= _with_channel(
        db.execute(
            select(WatchedVideo.user_id, Video.channel_id)
            .join(Video, Video.id == WatchedVideo.video_id)
            .where(Video.format == kind.value, Video.channel_id.is_not(None))
        ).all()
    )
    pairs |= _with_channel(
        db.execute(
            select(VideoReaction.user_id, Video.channel_id)
            .join(Video, Video.id == VideoReaction.video_id)
            .where(Video.format == kind.value, Video.channel_id.is_not(None))
        ).all()
    )
    pairs |= _with_channel(db.execute(select(user_follows.c.user_id, user_follows.c.channel_id)).all())

    rates = [_rate_channel(db, user_id, channel_id, kind) for user_id, channel_id in pairs]
    if not rates:
        return None
    return sum(rates) / len(rates)


def video_score(channel_rate: float) -> float:
    """Score of a video: its channel's rate, within 0 to 1.

    This is the formula the feed uses (see ``feed_service``). The feed calls it for every video at
    once, with the rates it has loaded, so no channel's rate is recalculated per video.
    """
    return min(1.0, channel_rate)


def _ratio(part: float, whole: float) -> float:
    """``part / whole``, or 0 when ``whole`` is 0."""
    return part / whole if whole else 0.0


def watched_points(video_seconds: float, watched_max: float) -> float:
    """Points, from 0 to ``watched_max``, for the seconds watched of one video.

    The tiers of ``WATCHED_TIERS`` are scaled from ``TIERS_REFERENCE_MAX`` to ``watched_max``.
    """
    if video_seconds <= 0:
        return 0.0
    scale = watched_max / TIERS_REFERENCE_MAX
    for limit, points in WATCHED_TIERS:
        if video_seconds < limit:
            return points * scale
    return watched_max


def total_watched_points(
    seconds_per_video: Sequence[float], a: algorithm_settings.AlgorithmSettings
) -> float:
    """Points, from 0 to ``a.watched_max``, of all the videos watched of a channel.

    The sum saturates towards ``a.watched_max``, so the score stays in range.
    """
    total = sum(watched_points(seconds, a.watched_max) for seconds in seconds_per_video)
    return a.watched_max * (1 - math.exp(-total / a.watched_saturation))


def _rate_channel(db: Session, user_id: int, channel_id: int, kind: VideoFormat) -> float:
    """Score from 0 to 1 of a channel for one kind of video, from the videos of that kind only.

    Likes add to the score and dislikes subtract from it. Following the channel counts for both
    kinds, since it is a choice about the channel and not about one video.
    """
    found(db.get(User, user_id), "user_not_found")
    found(db.get(Channel, channel_id), "channel_not_found")

    sub = 1 if user_service.is_following_channel(db, user_id, channel_id) else 0

    channel_watched, seconds_watched, total_duration = db.execute(
        select(
            func.count(WatchedVideo.id),
            func.coalesce(func.sum(WatchedVideo.watched_seconds), 0),
            func.coalesce(func.sum(Video.duration), 0),
        )
        .join(Video, Video.id == WatchedVideo.video_id)
        .where(
            WatchedVideo.user_id == user_id,
            Video.channel_id == channel_id,
            Video.format == kind.value,
        )
    ).one()

    likes, dislikes = db.execute(
        select(
            func.coalesce(func.sum(case((VideoReaction.reaction == LIKE, 1), else_=0)), 0),
            func.coalesce(func.sum(case((VideoReaction.reaction == DISLIKE, 1), else_=0)), 0),
        )
        .join(Video, Video.id == VideoReaction.video_id)
        .where(
            VideoReaction.user_id == user_id,
            Video.channel_id == channel_id,
            Video.format == kind.value,
        )
    ).one()

    seconds_per_video = db.scalars(
        select(WatchedVideo.watched_seconds)
        .join(Video, Video.id == WatchedVideo.video_id)
        .where(
            WatchedVideo.user_id == user_id,
            Video.channel_id == channel_id,
            Video.format == kind.value,
        )
    ).all()
    a = algorithm_settings.current()
    watched_score = total_watched_points(seconds_per_video, a)
    watched_seconds_rate = _ratio(seconds_watched, total_duration)
    # Dislikes are a share of every video of the channel of this kind, not of the few the user
    # watched: one dislike on a small sample must not wipe out the channel's score.
    channel_videos = db.scalar(
        select(func.count(Video.id)).where(
            Video.channel_id == channel_id,
            Video.format == kind.value,
            not_deleted(),
        )
    ) or 0
    like_rate = _ratio(likes, channel_watched)
    dislike_rate = _ratio(dislikes, channel_videos)

    score = (
        sub * a.weight_follow
        + watched_score
        + watched_seconds_rate * a.weight_watched_seconds
        + like_rate * a.weight_like
        - dislike_rate * a.weight_dislike
    ) / score_normalizer(a)
    return min(1.0, max(0.0, score))


def channels_with_data(db: Session, user_id: int, kind: VideoFormat) -> set[int]:
    """Channels the user has data on for one kind: a watched or reacted video of that kind, or
    following the channel (which counts for both kinds). Same rule as ``has_data``, for all
    channels."""
    watched = db.scalars(
        select(Video.channel_id)
        .select_from(Video)
        .join(WatchedVideo, WatchedVideo.video_id == Video.id)
        .where(
            WatchedVideo.user_id == user_id,
            Video.format == kind.value,
            Video.channel_id.is_not(None),
        )
    ).all()
    reacted = db.scalars(
        select(Video.channel_id)
        .select_from(Video)
        .join(VideoReaction, VideoReaction.video_id == Video.id)
        .where(
            VideoReaction.user_id == user_id,
            Video.format == kind.value,
            Video.channel_id.is_not(None),
        )
    ).all()
    followed = db.scalars(
        select(user_follows.c.channel_id).where(user_follows.c.user_id == user_id)
    ).all()
    return {channel_id for channel_id in (*watched, *reacted, *followed) if channel_id is not None}


def user_default_rate(
    db: Session, user_id: int, kind: VideoFormat, with_data: set[int] | None = None
) -> float:
    """Rate of a channel the user has no data on, for one kind of video.

    It is the average of the user's rates on the channels they do have data on, whenever they were
    added. Without any, it is ``expected_channel_rate``. ``with_data`` saves a query when the caller
    already has the channels (see ``channels_with_data``).
    """
    if with_data is None:
        with_data = channels_with_data(db, user_id, kind)
    if not with_data:
        return expected_channel_rate(kind)
    rates = db.scalars(
        select(ChannelRate.rate).where(
            ChannelRate.user_id == user_id,
            ChannelRate.format == kind.value,
            ChannelRate.channel_id.in_(with_data),
        )
    ).all()
    if not rates:
        return expected_channel_rate(kind)
    return sum(rates) / len(rates)


def refresh_channel_rate(db: Session, user_id: int, channel_id: int) -> None:
    """Recomputes and saves both rates of a channel for a user: long videos and Shorts.

    A channel without data for a kind gets the user's default rate for that kind (see
    ``user_default_rate``). The feed does not use that stored default: it computes it when it
    orders the videos, so it always follows the user's current data.
    """
    for kind in VideoFormat:
        if has_data(db, user_id, channel_id, kind):
            rate = _rate_channel(db, user_id, channel_id, kind)
        else:
            rate = user_default_rate(db, user_id, kind)
        saved = db.get(ChannelRate, (user_id, channel_id, kind.value))
        if saved is None:
            db.add(
                ChannelRate(user_id=user_id, channel_id=channel_id, format=kind.value, rate=rate)
            )
        else:
            saved.rate = rate
    db.commit()


def refresh_all_rates(db: Session) -> int:
    """Recalculates the rates of every (user, channel) pair with a row or with data, after a change
    of the algorithm's settings or of the expected rates. Returns how many pairs were refreshed."""
    pairs = _with_channel(db.execute(select(ChannelRate.user_id, ChannelRate.channel_id)).all())
    pairs |= _with_channel(
        db.execute(
            select(WatchedVideo.user_id, Video.channel_id)
            .join(Video, Video.id == WatchedVideo.video_id)
            .where(Video.channel_id.is_not(None))
        ).all()
    )
    pairs |= _with_channel(
        db.execute(
            select(VideoReaction.user_id, Video.channel_id)
            .join(Video, Video.id == VideoReaction.video_id)
            .where(Video.channel_id.is_not(None))
        ).all()
    )
    pairs |= _with_channel(db.execute(select(user_follows.c.user_id, user_follows.c.channel_id)).all())
    for user_id, channel_id in pairs:
        refresh_channel_rate(db, user_id, channel_id)
    return len(pairs)


def average_channel_rates(db: Session, kind: VideoFormat) -> dict[int, float]:
    """Average rate of each channel for one kind of video, over the users that have one."""
    rows = db.execute(
        select(ChannelRate.channel_id, func.avg(ChannelRate.rate))
        .where(ChannelRate.format == kind.value)
        .group_by(ChannelRate.channel_id)
    ).all()
    return {channel_id: float(rate) for channel_id, rate in rows}


