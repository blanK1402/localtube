"""Health check endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.schemas.common import ConnectivityRead, HealthResponse
from app.services import connectivity

router = APIRouter(tags=["health"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/health", response_model=HealthResponse, summary="API health status")
def health_check(db: DbSession) -> HealthResponse:
    """Checks that the API responds and that the database is reachable."""
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"

    return HealthResponse(
        status="ok",
        version=settings.app_version,
        database=db_status,
    )


@router.get("/ping", status_code=status.HTTP_200_OK, summary="Simple ping")
def ping() -> dict[str, str]:
    """Replies with ``pong`` without touching the database."""
    return {"message": "pong"}


@router.get("/connectivity", response_model=ConnectivityRead, summary="Whether the server reaches YouTube")
def read_connectivity() -> ConnectivityRead:
    """``internet`` false: the downloaded videos still play, but nothing new can be downloaded."""
    online, checked_at = connectivity.internet()
    return ConnectivityRead(internet=online, checked_at=checked_at)
