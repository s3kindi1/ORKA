"""Schemas for the shared team campaign calendar."""

from datetime import date, datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from src.models.calendar_event import CalendarEventType


class CalendarEventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    event_type: CalendarEventType = CalendarEventType.campaign
    start_date: date
    end_date: Optional[date] = None  # defaults to start_date (single-day slot)
    all_day: bool = True
    campaign_id: Optional[UUID] = None
    notes: Optional[str] = Field(default=None, max_length=2000)
    color: Optional[str] = Field(default=None, max_length=16)

    @model_validator(mode="after")
    def _check_dates(self) -> "CalendarEventCreate":
        if self.end_date is None:
            self.end_date = self.start_date
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date.")
        return self


class CalendarEventResponse(BaseModel):
    id: UUID
    org_id: UUID
    title: str
    event_type: CalendarEventType
    start_date: date
    end_date: date
    all_day: bool
    campaign_id: Optional[UUID]
    notes: Optional[str]
    color: Optional[str]
    created_by: UUID
    created_at: datetime

    model_config = {"from_attributes": True}
