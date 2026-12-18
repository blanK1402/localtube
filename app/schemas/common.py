"""Schemas for general responses."""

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
