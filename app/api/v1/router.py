"""Router aggregator for the API v1."""

from fastapi import APIRouter, Depends

from app.api.auth import get_current_user, require_admin
from app.api.v1.endpoints import (
    algorithm,
    auth,
    channels,
    download_lists,
    download_options,
    downloads,
    health,
    maintenance,
    opensubtitles,
    sync,
    users,
    video_management,
    videos,
    watched_videos,
)

api_router = APIRouter()

# Who may call what. Routes that are not listed here need no account (health, sign-in). The
# routes of the endpoint modules that mix roles (channels, users, settings) mark the restricted ones
# themselves. Users watch; the downloads, deleting and the settings are for administrators.
SIGNED_IN = [Depends(get_current_user)]
ADMIN_ONLY = [Depends(require_admin)]

api_router.include_router(health.router)
api_router.include_router(auth.router)
# Media files (`/file`, thumbnails, subtitles) carry no header: see the endpoints.
api_router.include_router(videos.router)
api_router.include_router(video_management.router, dependencies=ADMIN_ONLY)
api_router.include_router(download_options.router, dependencies=SIGNED_IN)
api_router.include_router(algorithm.router, dependencies=SIGNED_IN)
api_router.include_router(downloads.router, dependencies=ADMIN_ONLY)
api_router.include_router(download_lists.router, dependencies=ADMIN_ONLY)
api_router.include_router(opensubtitles.router, dependencies=ADMIN_ONLY)
api_router.include_router(users.router)
api_router.include_router(channels.router, dependencies=SIGNED_IN)
api_router.include_router(sync.router, dependencies=ADMIN_ONLY)
api_router.include_router(maintenance.router, dependencies=ADMIN_ONLY)
api_router.include_router(watched_videos.router)
