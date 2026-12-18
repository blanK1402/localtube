"""The rate algorithm's parameters, set from the settings page."""

from fastapi import APIRouter, Depends

from app.api.auth import DbSession, require_admin
from app.core.errors import ApiError
from app.models.video import VideoFormat
from app.schemas.algorithm import AlgorithmRead, AlgorithmWrite
from app.services import algorithm_settings, rate_service

router = APIRouter(prefix="/algorithm", tags=["algorithm"])


def _read() -> AlgorithmRead:
    a = algorithm_settings.current()
    return AlgorithmRead(
        weight_follow=a.weight_follow,
        weight_watched_seconds=a.weight_watched_seconds,
        weight_like=a.weight_like,
        weight_dislike=a.weight_dislike,
        watched_max=a.watched_max,
        watched_saturation=a.watched_saturation,
        new_channel_rate_video=a.new_channel_rate_video,
        new_channel_rate_short=a.new_channel_rate_short,
        new_channel_rate_video_effective=rate_service.expected_channel_rate(VideoFormat.VIDEO),
        new_channel_rate_short_effective=rate_service.expected_channel_rate(VideoFormat.SHORT),
    )


@router.get("", response_model=AlgorithmRead, summary="Parameters of the rate algorithm")
def get_algorithm() -> AlgorithmRead:
    return _read()


@router.put("", response_model=AlgorithmRead, summary="Save one parameter of the rate algorithm", dependencies=[Depends(require_admin)])
def put_algorithm(payload: AlgorithmWrite, db: DbSession) -> AlgorithmRead:
    try:
        algorithm_settings.save(payload.name, payload.value)
    except algorithm_settings.InvalidAlgorithmValue as exc:
        raise ApiError.from_error(422, exc) from exc
    # The stored rates were computed with the old weights: recalculate them now, so the feed
    # orders by the new settings at once.
    rate_service.refresh_all_rates(db)
    return _read()
