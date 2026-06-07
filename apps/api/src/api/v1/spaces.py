"""Spaces routes (§M1b) — spaces, members, budgets, allocations, overview.

Org is taken from the authenticated context (RLS-scoped), consistent with the
rest of the API, rather than a path param.
"""

from uuid import UUID

from fastapi import APIRouter, Depends

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.space import (
    BudgetAllocationCreate,
    BudgetAllocationResponse,
    BudgetOverviewResponse,
    SpaceBudgetCreate,
    SpaceBudgetResponse,
    SpaceCreate,
    SpaceMemberAdd,
    SpaceMemberResponse,
    SpaceResponse,
    SpaceUpdate,
)
from src.services import space as space_svc

router = APIRouter(prefix="/spaces", tags=["spaces"])


# ── Budget overview (must precede /{space_id}) ────────────────────────

@router.get("/budget-overview", response_model=BudgetOverviewResponse)
async def budget_overview(ctx: AuthCtx, db: DB) -> BudgetOverviewResponse:
    data = await space_svc.budget_overview(db=db, org_id=ctx.org_id)
    return BudgetOverviewResponse.model_validate(data)


# ── Spaces ────────────────────────────────────────────────────────────

@router.get("", response_model=list[SpaceResponse])
async def list_spaces(ctx: AuthCtx, db: DB) -> list[SpaceResponse]:
    rows = await space_svc.list_spaces(
        db=db, org_id=ctx.org_id, user_id=ctx.user_id, actor_role=ctx.role
    )
    out = []
    for space, count, is_member in rows:
        resp = SpaceResponse.model_validate(space)
        resp.member_count = count
        resp.is_member = is_member
        out.append(resp)
    return out


@router.post("", response_model=SpaceResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def create_space(body: SpaceCreate, ctx: AuthCtx, db: DB) -> SpaceResponse:
    space = await space_svc.create_space(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id, name=body.name,
        description=body.description, visibility=body.visibility,
        parent_space_id=body.parent_space_id,
    )
    resp = SpaceResponse.model_validate(space)
    resp.member_count = 1
    resp.is_member = True  # creator is added as a lead
    return resp


@router.get("/{space_id}", response_model=SpaceResponse)
async def get_space(space_id: UUID, ctx: AuthCtx, db: DB) -> SpaceResponse:
    space = await space_svc.get_space_for_read(
        db=db, space_id=space_id, user_id=ctx.user_id, actor_role=ctx.role
    )
    resp = SpaceResponse.model_validate(space)
    resp.is_member = await space_svc.is_space_member(
        db=db, space_id=space_id, user_id=ctx.user_id
    )
    return resp


@router.patch("/{space_id}", response_model=SpaceResponse)
async def update_space(space_id: UUID, body: SpaceUpdate, ctx: AuthCtx, db: DB) -> SpaceResponse:
    space = await space_svc.update_space(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        actor_role=ctx.role, name=body.name, description=body.description,
        visibility=body.visibility,
    )
    return SpaceResponse.model_validate(space)


@router.delete("/{space_id}", response_model=MessageResponse)
async def archive_space(space_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await space_svc.archive_space(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role
    )
    return MessageResponse(message="Space archived.")


# ── Members ───────────────────────────────────────────────────────────

@router.get("/{space_id}/members", response_model=list[SpaceMemberResponse])
async def list_members(space_id: UUID, ctx: AuthCtx, db: DB) -> list[SpaceMemberResponse]:
    members = await space_svc.list_members(
        db=db, space_id=space_id, user_id=ctx.user_id, actor_role=ctx.role
    )
    return [SpaceMemberResponse.model_validate(m) for m in members]


@router.post("/{space_id}/members", response_model=SpaceMemberResponse, status_code=201)
async def add_member(space_id: UUID, body: SpaceMemberAdd, ctx: AuthCtx, db: DB) -> SpaceMemberResponse:
    m = await space_svc.add_member(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role,
        user_id=body.user_id, role=body.role, display_name=body.display_name, avatar_url=body.avatar_url,
    )
    return SpaceMemberResponse.model_validate(m)


@router.delete("/{space_id}/members/{user_id}", response_model=MessageResponse)
async def remove_member(space_id: UUID, user_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await space_svc.remove_member(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        actor_role=ctx.role, target_user_id=user_id,
    )
    return MessageResponse(message="Member removed.")


@router.post("/{space_id}/join", response_model=SpaceMemberResponse, status_code=201)
async def join_space(space_id: UUID, ctx: AuthCtx, db: DB) -> SpaceMemberResponse:
    m = await space_svc.join_space(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role,
    )
    return SpaceMemberResponse.model_validate(m)


@router.post("/{space_id}/leave", response_model=MessageResponse)
async def leave_space(space_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await space_svc.leave_space(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id,
    )
    return MessageResponse(message="Left space.")


# ── Budget & allocations ──────────────────────────────────────────────

@router.get("/{space_id}/budget", response_model=SpaceBudgetResponse | None)
async def get_budget(space_id: UUID, ctx: AuthCtx, db: DB) -> SpaceBudgetResponse | None:
    budget = await space_svc.get_space_budget(
        db=db, space_id=space_id, user_id=ctx.user_id, actor_role=ctx.role
    )
    return SpaceBudgetResponse.model_validate(budget) if budget else None


@router.post("/{space_id}/budget", response_model=SpaceBudgetResponse, status_code=201)
async def create_budget(space_id: UUID, body: SpaceBudgetCreate, ctx: AuthCtx, db: DB) -> SpaceBudgetResponse:
    budget = await space_svc.create_space_budget(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role,
        period=body.period, total_amount=body.total_amount, currency=body.currency,
    )
    return SpaceBudgetResponse.model_validate(budget)


@router.get("/{space_id}/budget/allocations", response_model=list[BudgetAllocationResponse])
async def list_allocations(space_id: UUID, ctx: AuthCtx, db: DB) -> list[BudgetAllocationResponse]:
    allocs = await space_svc.list_allocations(
        db=db, space_id=space_id, user_id=ctx.user_id, actor_role=ctx.role
    )
    return [BudgetAllocationResponse.model_validate(a) for a in allocs]


@router.post("/{space_id}/budget/allocations", response_model=BudgetAllocationResponse, status_code=201)
async def create_allocation(space_id: UUID, body: BudgetAllocationCreate, ctx: AuthCtx, db: DB) -> BudgetAllocationResponse:
    alloc = await space_svc.create_allocation(
        db=db, space_id=space_id, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role,
        category=body.category, allocated_amount=body.allocated_amount, notes=body.notes,
    )
    return BudgetAllocationResponse.model_validate(alloc)
