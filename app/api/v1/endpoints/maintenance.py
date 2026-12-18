"""Database maintenance: emptying it, for an administrator."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.auth import require_admin
from app.core.database import get_db
from app.core.errors import ApiError
from app.models.user import User
from app.schemas.maintenance import WIPE_CONFIRMATION, WipeRead, WipeRequest
from app.services import maintenance_service

router = APIRouter(prefix="/maintenance", tags=["maintenance"])

DbSession = Annotated[Session, Depends(get_db)]
Administrator = Annotated[User, Depends(require_admin)]


@router.post(
    "/empty-database",
    response_model=WipeRead,
    summary="Empty the database, keeping the signed-in administrator",
)
def empty_database(payload: WipeRequest, admin: Administrator, db: DbSession) -> WipeRead:
    """Removes every account but the caller's, and every video, channel, reaction and history. The
    caller's own history goes too; its account stays. The files on disk are not touched.
    The request must repeat the confirmation word."""
    if payload.confirm != WIPE_CONFIRMATION:
        raise ApiError(status.HTTP_400_BAD_REQUEST, "confirmation_mismatch")
    removed = maintenance_service.wipe_database(db, admin.id)
    return WipeRead(removed=removed)
