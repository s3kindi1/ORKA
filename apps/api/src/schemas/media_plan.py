from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.media_plan import MediaChannel, MediaFlightStatus, MediaPlanObjective, MediaPlanStatus


class MediaPlanCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    objective: MediaPlanObjective
    total_budget: Decimal = Field(gt=0)
    currency: str = Field(default="OMR", min_length=3, max_length=3)
    start_date: date
    end_date: date
    campaign_id: Optional[UUID] = None
    space_id: Optional[UUID] = None
    target_audience: Optional[dict] = None


class MediaChannelCreateRequest(BaseModel):
    channel: MediaChannel
    allocated_budget: Decimal = Field(ge=0)
    objective_kpis: Optional[dict] = None
    notes: Optional[str] = None


class MediaFlightCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    start_date: date
    end_date: date
    budget: Decimal = Field(gt=0)
    placement_type: Optional[str] = None
    creative_ref: Optional[str] = None


class MediaFlightResponse(BaseModel):
    id: UUID
    channel_id: UUID
    title: str
    placement_type: Optional[str]
    start_date: date
    end_date: date
    budget: Decimal
    actual_spend: Decimal
    status: MediaFlightStatus

    model_config = {"from_attributes": True}


class MediaChannelResponse(BaseModel):
    id: UUID
    plan_id: UUID
    channel: MediaChannel
    allocated_budget: Decimal
    objective_kpis: Optional[dict]
    notes: Optional[str]
    flights: list[MediaFlightResponse] = []

    model_config = {"from_attributes": True}


class MediaPlanResponse(BaseModel):
    id: UUID
    org_id: UUID
    space_id: Optional[UUID]
    campaign_id: Optional[UUID]
    title: str
    objective: MediaPlanObjective
    total_budget: Decimal
    currency: str
    start_date: date
    end_date: date
    status: MediaPlanStatus
    approved_by: Optional[UUID]
    approved_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class MediaPlanCalendarResponse(MediaPlanResponse):
    """Plan plus its full channel/flight tree — drives the Gantt calendar (§M5)."""

    channels: list[MediaChannelResponse] = []
