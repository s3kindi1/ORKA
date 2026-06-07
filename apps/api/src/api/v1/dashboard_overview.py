"""Dashboard overview route (§M4) — single aggregated org dashboard payload."""

from fastapi import APIRouter

from src.core.dependencies import DB, AuthCtx
from src.schemas.dashboard import DashboardOverviewResponse
from src.services import dashboard_overview as overview_svc

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
async def get_overview(ctx: AuthCtx, db: DB) -> DashboardOverviewResponse:
    data = await overview_svc.overview(db=db, org_id=ctx.org_id)
    return DashboardOverviewResponse.model_validate(data)
