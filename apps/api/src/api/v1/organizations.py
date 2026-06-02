"""Organisation management routes."""

from fastapi import APIRouter, Depends

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.organization import (
    DepartmentCreate,
    DepartmentResponse,
    OrgResponse,
    OrgUpdateRequest,
)
from src.services import organization as org_svc

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("/me", response_model=OrgResponse)
async def get_my_org(ctx: AuthCtx, db: DB) -> OrgResponse:
    org = await org_svc.get_org(db=db, org_id=ctx.org_id)
    return OrgResponse.model_validate(org)


@router.patch(
    "/me",
    response_model=OrgResponse,
    dependencies=[Depends(require_role(UserRole.org_admin))],
)
async def update_my_org(body: OrgUpdateRequest, ctx: AuthCtx, db: DB) -> OrgResponse:
    org = await org_svc.update_org(
        db=db,
        org_id=ctx.org_id,
        actor_id=ctx.user_id,
        name=body.name,
        settings=body.settings,
    )
    return OrgResponse.model_validate(org)


@router.get("/me/departments", response_model=list[DepartmentResponse])
async def list_departments(ctx: AuthCtx, db: DB) -> list[DepartmentResponse]:
    depts = await org_svc.list_departments(db=db, org_id=ctx.org_id)
    return [DepartmentResponse.model_validate(d) for d in depts]


@router.post(
    "/me/departments",
    response_model=DepartmentResponse,
    status_code=201,
    dependencies=[Depends(require_role(UserRole.org_admin))],
)
async def create_department(body: DepartmentCreate, ctx: AuthCtx, db: DB) -> DepartmentResponse:
    dept = await org_svc.create_department(
        db=db,
        org_id=ctx.org_id,
        actor_id=ctx.user_id,
        name=body.name,
        parent_id=body.parent_id,
    )
    return DepartmentResponse.model_validate(dept)
