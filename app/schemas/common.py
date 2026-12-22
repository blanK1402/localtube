"""Schemas for general responses."""

from datetime import datetime

from pydantic import BaseModel


class Message(BaseModel):
    """Simple message response."""

    message: str


class HealthResponse(BaseModel):
    """Health status of the API."""

    status: str
    version: str
    database: str


class ErrorResponse(BaseModel):
    """Standard error response."""

    detail: str


class ConnectivityRead(BaseModel):
    """Whether the server reaches YouTube, and when that was checked (kept for a minute)."""

    internet: bool
    checked_at: datetime
