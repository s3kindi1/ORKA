"""Shared Pydantic schemas used across the API."""

from typing import Any, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class ErrorResponse(BaseModel):
    error: ErrorDetail


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    cursor: str | None = None

    model_config = ConfigDict(arbitrary_types_allowed=True)


class MessageResponse(BaseModel):
    message: str
