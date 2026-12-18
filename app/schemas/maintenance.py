"""Schemas for the database maintenance of the administrator."""

from pydantic import BaseModel, Field

#: The word the administrator types to confirm that the database is emptied.
WIPE_CONFIRMATION = "VACIAR"


class WipeRequest(BaseModel):
    confirm: str = Field(max_length=16)


class WipeRead(BaseModel):
    """Rows removed per table."""

    removed: dict[str, int]
