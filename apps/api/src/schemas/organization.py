"""Organization request/response Pydantic schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.organization import OrgPlan


class OrgCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    slug: str = Field(min_length=2, max_length=128, pattern=r"^[a-z0-9-]+$")
    plan: OrgPlan = OrgPlan.free


class OrgUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    settings: dict | None = None


class OrgResponse(BaseModel):
    id: UUID
    name: str
    slug: str
    join_code: str | None = None
    plan: OrgPlan
    settings: dict
    created_at: datetime

    model_config = {"from_attributes": True}


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    parent_id: UUID | None = None


class DepartmentResponse(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    parent_id: UUID | None
    created_at: datetime

    model_config = {"from_attributes": True}
