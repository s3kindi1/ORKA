"""Organisation settings routes."""

from fastapi import APIRouter, Depends

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.settings import OrgSettingsResponse, OrgSettingsUpdate
from src.services import settings as settings_svc

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=dict)
async def get_settings(ctx: AuthCtx, db: DB) -> dict:
    return await settings_svc.get_settings(db=db, org_id=ctx.org_id)


@router.patch("", response_model=dict,
              dependencies=[Depends(require_role(UserRole.org_admin))])
async def update_settings(body: OrgSettingsUpdate, ctx: AuthCtx, db: DB) -> dict:
    patch = body.model_dump(exclude_none=True)
    return await settings_svc.update_settings(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id, patch=patch
    )
