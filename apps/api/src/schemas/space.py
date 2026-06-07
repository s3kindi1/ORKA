"""Schemas for Spaces, members, budgets, allocations (§M1b)."""

from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.space import (
    SpaceBudgetPeriod,
    SpaceBudgetStatus,
    SpaceMemberRole,
    SpaceVisibility,
)


# ── Space ─────────────────────────────────────────────────────────────

class SpaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    visibility: SpaceVisibility = SpaceVisibility.private
    parent_space_id: Optional[UUID] = None


class SpaceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    visibility: Optional[SpaceVisibility] = None


class SpaceResponse(BaseModel):
    id: UUID
    org_id: UUID
    name: str
    description: Optional[str]
    visibility: SpaceVisibility
    parent_space_id: Optional[UUID]
    owner_id: UUID
    created_by: UUID
    archived_at: Optional[datetime]
    created_at: datetime
    member_count: int = 0
    is_member: bool = False

    model_config = {"from_attributes": True}


# ── Members ───────────────────────────────────────────────────────────

class SpaceMemberAdd(BaseModel):
    user_id: UUID
    role: SpaceMemberRole = SpaceMemberRole.viewer
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None


class SpaceMemberUpdate(BaseModel):
    role: SpaceMemberRole


class SpaceMemberResponse(BaseModel):
    user_id: UUID
    space_id: UUID
    role: SpaceMemberRole
    display_name: Optional[str]
    avatar_url: Optional[str]
    joined_at: datetime

    model_config = {"from_attributes": True}


# ── Budgets ───────────────────────────────────────────────────────────

class SpaceBudgetCreate(BaseModel):
    period: SpaceBudgetPeriod = SpaceBudgetPeriod.quarterly
    total_amount: Decimal = Field(gt=0)
    currency: str = Field(default="OMR", min_length=3, max_length=3)


class SpaceBudgetResponse(BaseModel):
    id: UUID
    space_id: UUID
    period: SpaceBudgetPeriod
    total_amount: Decimal
    currency: str
    allocated_amount: Decimal
    spent_amount: Decimal
    status: SpaceBudgetStatus
    approved_by: Optional[UUID]
    approved_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Allocations ───────────────────────────────────────────────────────

class BudgetAllocationCreate(BaseModel):
    category: str = Field(min_length=1, max_length=64)
    allocated_amount: Decimal = Field(ge=0)
    notes: Optional[str] = None


class BudgetAllocationResponse(BaseModel):
    id: UUID
    space_budget_id: UUID
    category: str
    allocated_amount: Decimal
    spent_amount: Decimal
    notes: Optional[str]

    model_config = {"from_attributes": True}


# ── Budget overview (org → space drill-down) ──────────────────────────

class SpaceBudgetNode(BaseModel):
    space_id: UUID
    name: str
    parent_space_id: Optional[UUID]
    total_amount: Decimal
    allocated_amount: Decimal
    spent_amount: Decimal
    utilization_pct: float


class BudgetOverviewResponse(BaseModel):
    org_total: Decimal
    org_allocated: Decimal
    org_spent: Decimal
    spaces: list[SpaceBudgetNode]
