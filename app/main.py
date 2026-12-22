"""Entry point of the FastAPI application."""

import logging
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from subs_kit import SubsError, cache as track_cache

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import ApiError, render
from app.core.logging import setup_logging
from app.core.security_headers import SecurityHeaders
from app.services import auto_download_service, download_location, downloader

setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Application lifespan: startup and shutdown."""
    try:
        download_location.ensure_dir()
    except OSError:
        # A folder on a disconnected disk or one that cannot be created: the app still starts, and
        # the downloads fail until it is back.
        logger.exception("The download folder is not available")
    # Partial files of an interrupted cut, conversion or copy: never served, so they go.
    try:
        track_cache.remove_partial_files(download_location.track_cache_dir())
    except (OSError, RuntimeError):
        logger.exception("The track cache could not be cleaned")
    # A run that stopped left its downloads as downloading: they go back to the queue, which starts again.
    try:
        with SessionLocal() as db:
            recovered = downloader.recover_interrupted(db)
        if recovered:
            logger.info("%s interrupted download(s) back in the queue", recovered)
    except Exception:
        logger.exception("The interrupted downloads could not be recovered")
    # Looks every so often for new uploads of the channels of the auto download lists.
    auto_download_service.start_watcher()
    logger.info("Starting %s v%s", settings.app_name, settings.app_version)
    yield
    auto_download_service.stop_watcher()
    logger.info("Stopping %s", settings.app_name)


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
    description="API of LocalTube: YouTube channels and videos, downloaded and watched at home.",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Added last, so it wraps every answer, the CORS ones included.
app.add_middleware(SecurityHeaders)


def _coded_response(
    status_code: int,
    code: str,
    headers: dict[str, str] | None = None,
    extra: Mapping[str, object] | None = None,
    **params: object,
) -> JSONResponse:
    """The body every error has: `detail` in English, the `code`, and the message in each
    language."""
    messages = render(code, params)
    content = {"detail": messages["en"], "code": code, "messages": messages, **(extra or {})}
    return JSONResponse(status_code=status_code, content=content, headers=headers)


@app.exception_handler(ApiError)
async def api_error_handler(_request: Request, error: ApiError) -> JSONResponse:
    """`detail` in English, plus the `code` and the message in each language: the front end shows its own."""
    return JSONResponse(
        status_code=error.status_code,
        content={"detail": error.detail, "code": error.code, "messages": error.messages},
        headers=error.headers,
    )


#: The code of each status the framework answers by itself (a route that does not exist, a method
#: the route does not take...). Any other status gets `http_error`.
_STATUS_CODES = {
    400: "bad_request",
    401: "sign_in_required",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    413: "request_too_large",
    429: "too_many_requests",
}


@app.exception_handler(SubsError)
async def subs_error_handler(_request: Request, error: SubsError) -> JSONResponse:
    """A failure of subs-kit (tracks, subtitles): its code has a message in the catalog."""
    return _coded_response(error.status_code, error.code, **error.params)


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_request: Request, error: StarletteHTTPException) -> JSONResponse:
    """Errors raised by FastAPI or Starlette rather than by the app, in the shape of `ApiError`."""
    code = _STATUS_CODES.get(error.status_code)
    headers = getattr(error, "headers", None)
    if code is None:
        return _coded_response(error.status_code, "http_error", headers, status=error.status_code)
    return _coded_response(error.status_code, code, headers)


def _field_name(location: tuple[object, ...]) -> str:
    """`("body", "folder")` as `folder`: where the value was is left out, the field stays."""
    where = ("body", "query", "path", "header", "cookie")
    parts = [str(part) for part in location if part not in where]
    return ".".join(parts)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, error: RequestValidationError
) -> JSONResponse:
    """A request whose values do not fit the route: 422 with the fields at fault, and each reason in
    `errors` (in English, as Pydantic gives it), so a form can point at the field."""
    problems = [
        {
            "field": _field_name(tuple(problem.get("loc", ()))),
            "message": str(problem.get("msg", "")),
        }
        for problem in error.errors()
    ]
    fields = sorted({problem["field"] for problem in problems if problem["field"]})
    extra = {"errors": problems}
    if not fields:
        return _coded_response(422, "invalid_request", extra=extra)
    return _coded_response(422, "invalid_fields", extra=extra, fields=", ".join(fields))


app.include_router(api_router, prefix=settings.api_v1_prefix)

# Thumbnails and avatars, under the same `/cache` path the front end uses.
settings.asset_cache_dir.mkdir(parents=True, exist_ok=True)
app.mount("/cache", StaticFiles(directory=settings.asset_cache_dir), name="cache")


@app.get("/", tags=["root"], summary="API root")
def root() -> dict[str, str]:
    """Informative redirect to the documentation."""
    return {"message": settings.app_name, "docs": "/docs"}
