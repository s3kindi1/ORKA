"""Budget management routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.budget import (
    BudgetAllocateRequest,
    BudgetCreateRequest,
    BudgetResponse,
    CostCenterCreate,
    VendorCostCreate,
    VendorCostResponse,
)
from src.schemas.common import MessageResponse
from src.services import budget as budget_svc

router = APIRouter(prefix="/budgets", tags=["budgets"])


@router.post("", response_model=BudgetResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def create_budget(body: BudgetCreateRequest, ctx: AuthCtx, db: DB) -> BudgetResponse:
    b = await budget_svc.create_budget(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        name=body.name, total_amount=body.total_amount,
        currency=body.currency, campaign_id=body.campaign_id,
    )
    return BudgetResponse.model_validate(b)


@router.get("", response_model=list[BudgetResponse])
async def list_budgets(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
) -> list[BudgetResponse]:
    budgets = await budget_svc.list_budgets(db=db, org_id=ctx.org_id, limit=limit)
    return [BudgetResponse.model_validate(b) for b in budgets]


@router.get("/{budget_id}", response_model=BudgetResponse)
async def get_budget(budget_id: UUID, ctx: AuthCtx, db: DB) -> BudgetResponse:
    return BudgetResponse.model_validate(
        await budget_svc.get_budget(db=db, budget_id=budget_id)
    )


@router.post("/{budget_id}/allocate", response_model=BudgetResponse,
             dependencies=[Depends(require_role(UserRole.manager))])
async def allocate_budget(budget_id: UUID, body: BudgetAllocateRequest,
                          ctx: AuthCtx, db: DB) -> BudgetResponse:
    b = await budget_svc.allocate(
        db=db, budget_id=budget_id, org_id=ctx.org_id,
        actor_id=ctx.user_id, amount=body.amount,
        cost_center_name=body.cost_center_name,
    )
    return BudgetResponse.model_validate(b)


@router.post("/{budget_id}/approve", response_model=BudgetResponse,
             dependencies=[Depends(require_role(UserRole.finance))])
async def approve_budget(budget_id: UUID, ctx: AuthCtx, db: DB) -> BudgetResponse:
    b = await budget_svc.approve_budget(
        db=db, budget_id=budget_id, org_id=ctx.org_id,
        actor_id=ctx.user_id, actor_role=ctx.role,
    )
    return BudgetResponse.model_validate(b)


@router.post("/{budget_id}/vendor-costs", response_model=VendorCostResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def add_vendor_cost(budget_id: UUID, body: VendorCostCreate,
                          ctx: AuthCtx, db: DB) -> VendorCostResponse:
    v = await budget_svc.add_vendor_cost(
        db=db, budget_id=budget_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        vendor_name=body.vendor_name, amount=body.amount,
        description=body.description, invoice_ref=body.invoice_ref,
    )
    return VendorCostResponse.model_validate(v)
