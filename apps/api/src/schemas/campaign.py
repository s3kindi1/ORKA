from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.campaign import CampaignStatus


class CampaignCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    objective: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget_total: Optional[Decimal] = Field(default=None, ge=0)
    space_id: Optional[UUID] = None


class CampaignUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    objective: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget_total: Optional[Decimal] = Field(default=None, ge=0)


class CampaignResponse(BaseModel):
    id: UUID
    org_id: UUID
    space_id: Optional[UUID]
    name: str
    status: CampaignStatus
    objective: Optional[str]
    start_date: Optional[date]
    end_date: Optional[date]
    budget_total: Optional[Decimal]
    created_by: Optional[UUID]
    approved_by: Optional[UUID]
    approved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CampaignTransitionRequest(BaseModel):
    status: CampaignStatus
    reason: Optional[str] = None
