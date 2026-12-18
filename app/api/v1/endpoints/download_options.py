"""YouTube download options, set from the settings page."""

from fastapi import APIRouter, Depends

from app.api.auth import require_admin
from app.core.errors import ApiError
from app.schemas.download_options import DownloadOptionsRead, DownloadOptionsWrite
from app.services import download_options, downloader

router = APIRouter(prefix="/download-options", tags=["download-options"])


def _read(options: download_options.DownloadOptions) -> DownloadOptionsRead:
    return DownloadOptionsRead(
        cookies_from_browser=options.cookies_from_browser,
        default_quality=options.default_quality,
        workers=options.workers,
        speed_limit=options.speed_limit,
    )


@router.get("", response_model=DownloadOptionsRead, summary="YouTube download options")
def get_options() -> DownloadOptionsRead:
    return _read(download_options.read())


@router.put("", response_model=DownloadOptionsRead, summary="Save the YouTube download options", dependencies=[Depends(require_admin)])
def put_options(payload: DownloadOptionsWrite) -> DownloadOptionsRead:
    """Each field is saved only when it is sent, so one Save button does not touch the others."""
    try:
        options = download_options.read()
        if "cookies_from_browser" in payload.model_fields_set:
            options = download_options.save_cookies_from_browser(payload.cookies_from_browser)
        if payload.default_quality is not None:
            options = download_options.save_default_quality(payload.default_quality)
        if payload.workers is not None:
            options = download_options.save_workers(payload.workers)
            # More workers: the queued downloads that now fit start at once.
            downloader.fill_free_slots()
        if payload.speed_limit is not None:
            before = download_options.speed_limit()
            options = download_options.save_speed_limit(payload.speed_limit)
            if options.speed_limit != before:
                # The running downloads take the new limit by starting again from their partial files.
                downloader.restart_running()
    except download_options.InvalidOption as exc:
        raise ApiError.from_error(422, exc) from exc
    return _read(options)
