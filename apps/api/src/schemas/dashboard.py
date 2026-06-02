from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.dashboard import DashboardVisibility, DashboardWidgetType


class DashboardCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    visibility: DashboardVisibility = DashboardVisibility.private
    team_id: Optional[UUID] = None
    refresh_interval: int = Field(default=0, ge=0)


class DashboardUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    visibility: Optional[DashboardVisibility] = None
    refresh_interval: Optional[int] = Field(default=None, ge=0)
    is_default: Optional[bool] = None


class WidgetPosition(BaseModel):
    x: int = Field(ge=0)
    y: int = Field(ge=0)
    w: int = Field(ge=1, le=12)
    h: int = Field(ge=1)


class WidgetCreateRequest(BaseModel):
    widget_type: DashboardWidgetType
    title: Optional[str] = Field(default=None, max_length=255)
    position: WidgetPosition
    config: dict = Field(default_factory=dict)


class WidgetUpdateRequest(BaseModel):
    title: Optional[str] = None
    position: Optional[WidgetPosition] = None
    config: Optional[dict] = None


class WidgetResponse(BaseModel):
    id: UUID
    dashboard_id: UUID
    widget_type: DashboardWidgetType
    title: Optional[str]
    position: dict
    config: dict
    created_at: datetime

    model_config = {"from_attributes": True}


class DashboardResponse(BaseModel):
    id: UUID
    org_id: UUID
    owner_id: UUID
    title: str
    description: Optional[str]
    visibility: DashboardVisibility
    team_id: Optional[UUID]
    is_default: bool
    refresh_interval: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
