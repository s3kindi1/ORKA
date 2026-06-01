from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.budget import BudgetStatus, VendorCostStatus


class BudgetCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    total_amount: Decimal = Field(gt=0)
    currency: str = Field(default="OMR", min_length=3, max_length=3)
    campaign_id: Optional[UUID] = None


class BudgetAllocateRequest(BaseModel):
    amount: Decimal = Field(gt=0)
    cost_center_name: Optional[str] = Field(default=None, max_length=255)


class BudgetResponse(BaseModel):
    id: UUID
    org_id: UUID
    campaign_id: Optional[UUID]
    name: str
    total_amount: Decimal
    allocated_amount: Decimal
    actual_spend: Decimal
    currency: str
    status: BudgetStatus
    approved_by: Optional[UUID]
    created_at: datetime

    model_config = {"from_attributes": True}


class CostCenterCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    allocated: Decimal = Field(gt=0)


class CostCenterResponse(BaseModel):
    id: UUID
    name: str
    allocated: Decimal
    actual_spend: Decimal

    model_config = {"from_attributes": True}


class VendorCostCreate(BaseModel):
    vendor_name: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None
    amount: Decimal = Field(gt=0)
    invoice_ref: Optional[str] = Field(default=None, max_length=128)


class VendorCostResponse(BaseModel):
    id: UUID
    vendor_name: str
    amount: Decimal
    status: VendorCostStatus
    invoice_ref: Optional[str]

    model_config = {"from_attributes": True}
