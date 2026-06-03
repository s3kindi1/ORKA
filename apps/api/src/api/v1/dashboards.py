"""Custom Dashboard routes (§M4)."""

from uuid import UUID

from fastapi import APIRouter, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.dashboard import DashboardVisibility, DashboardWidgetType
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.dashboard import (
    DashboardCreateRequest,
    DashboardResponse,
    DashboardUpdateRequest,
    WidgetCreateRequest,
    WidgetResponse,
    WidgetUpdateRequest,
)
from src.services import dashboard as dash_svc

router = APIRouter(prefix="/dashboards", tags=["dashboards"])


@router.get("", response_model=list[DashboardResponse])
async def list_dashboards(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[DashboardResponse]:
    items = await dash_svc.list_dashboards(db=db, org_id=ctx.org_id, user_id=ctx.user_id,
                                           is_super_admin=ctx.is_super_admin,
                                           limit=limit, offset=offset)
    return [DashboardResponse.model_validate(d) for d in items]


@router.post("", response_model=DashboardResponse, status_code=201)
async def create_dashboard(body: DashboardCreateRequest, ctx: AuthCtx, db: DB) -> DashboardResponse:
    d = await dash_svc.create_dashboard(
        db=db, org_id=ctx.org_id, owner_id=ctx.user_id,
        title=body.title, description=body.description,
        visibility=body.visibility, team_id=body.team_id,
        refresh_interval=body.refresh_interval,
    )
    return DashboardResponse.model_validate(d)


@router.get("/{dashboard_id}", response_model=DashboardResponse)
async def get_dashboard(dashboard_id: UUID, ctx: AuthCtx, db: DB) -> DashboardResponse:
    return DashboardResponse.model_validate(
        await dash_svc.get_dashboard_for_read(
            db=db, dashboard_id=dashboard_id, org_id=ctx.org_id,
            user_id=ctx.user_id, is_super_admin=ctx.is_super_admin,
        )
    )


@router.patch("/{dashboard_id}", response_model=DashboardResponse)
async def update_dashboard(
    dashboard_id: UUID, body: DashboardUpdateRequest, ctx: AuthCtx, db: DB
) -> DashboardResponse:
    d = await dash_svc.update_dashboard(
        db=db, dashboard_id=dashboard_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        title=body.title, description=body.description,
        visibility=body.visibility, refresh_interval=body.refresh_interval,
        is_default=body.is_default,
    )
    return DashboardResponse.model_validate(d)


@router.delete("/{dashboard_id}", response_model=MessageResponse)
async def delete_dashboard(dashboard_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await dash_svc.delete_dashboard(db=db, dashboard_id=dashboard_id,
                                    org_id=ctx.org_id, actor_id=ctx.user_id)
    return MessageResponse(message="Dashboard deleted.")


@router.post("/{dashboard_id}/duplicate", response_model=DashboardResponse, status_code=201)
async def duplicate_dashboard(dashboard_id: UUID, ctx: AuthCtx, db: DB) -> DashboardResponse:
    d = await dash_svc.duplicate_dashboard(db=db, dashboard_id=dashboard_id,
                                            org_id=ctx.org_id, actor_id=ctx.user_id)
    return DashboardResponse.model_validate(d)


@router.get("/{dashboard_id}/widgets", response_model=list[WidgetResponse])
async def list_widgets(dashboard_id: UUID, ctx: AuthCtx, db: DB) -> list[WidgetResponse]:
    widgets = await dash_svc.list_widgets(
        db=db, dashboard_id=dashboard_id, org_id=ctx.org_id,
        user_id=ctx.user_id, is_super_admin=ctx.is_super_admin,
    )
    return [WidgetResponse.model_validate(w) for w in widgets]


@router.post("/{dashboard_id}/widgets", response_model=WidgetResponse, status_code=201)
async def add_widget(
    dashboard_id: UUID, body: WidgetCreateRequest, ctx: AuthCtx, db: DB
) -> WidgetResponse:
    w = await dash_svc.add_widget(
        db=db, dashboard_id=dashboard_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        widget_type=body.widget_type, title=body.title,
        position=body.position.model_dump(), config=body.config,
    )
    return WidgetResponse.model_validate(w)


@router.patch("/{dashboard_id}/widgets/{widget_id}", response_model=WidgetResponse)
async def update_widget(
    dashboard_id: UUID, widget_id: UUID, body: WidgetUpdateRequest, ctx: AuthCtx, db: DB
) -> WidgetResponse:
    w = await dash_svc.update_widget(
        db=db, dashboard_id=dashboard_id, widget_id=widget_id,
        org_id=ctx.org_id, actor_id=ctx.user_id,
        title=body.title,
        position=body.position.model_dump() if body.position else None,
        config=body.config,
    )
    return WidgetResponse.model_validate(w)


@router.delete("/{dashboard_id}/widgets/{widget_id}", response_model=MessageResponse)
async def delete_widget(
    dashboard_id: UUID, widget_id: UUID, ctx: AuthCtx, db: DB
) -> MessageResponse:
    await dash_svc.delete_widget(db=db, dashboard_id=dashboard_id, widget_id=widget_id,
                                 org_id=ctx.org_id, actor_id=ctx.user_id)
    return MessageResponse(message="Widget deleted.")


@router.post("/{dashboard_id}/export", status_code=202)
async def export_dashboard(
    dashboard_id: UUID, ctx: AuthCtx, db: DB, fmt: str = Query(default="pdf")
) -> dict:
    """Trigger an async export job. Returns 202 + job_id to poll."""
    from src.services.report import create_report_job
    from src.models.report import ReportFormat
    try:
        report_fmt = ReportFormat(fmt)
    except ValueError:
        report_fmt = ReportFormat.pdf
    job = await create_report_job(
        db=db, org_id=ctx.org_id, requested_by=ctx.user_id,
        format=report_fmt,
        parameters={"entity_type": "dashboard", "entity_id": str(dashboard_id)},
    )
    return {"message": "Export enqueued.", "job_id": str(job.id)}
