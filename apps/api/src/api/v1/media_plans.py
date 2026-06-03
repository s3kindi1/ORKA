"""Media Planning routes (§M5)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.media_plan import (
    MediaChannelCreateRequest,
    MediaChannelResponse,
    MediaFlightCreateRequest,
    MediaFlightResponse,
    MediaPlanCalendarResponse,
    MediaPlanCreateRequest,
    MediaPlanResponse,
)
from src.services import media_plan as mp_svc

router = APIRouter(prefix="/media-plans", tags=["media-plans"])


@router.get("", response_model=list[MediaPlanResponse])
async def list_plans(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    space_id: UUID | None = Query(default=None),
) -> list[MediaPlanResponse]:
    plans = await mp_svc.list_plans(
        db=db, org_id=ctx.org_id, limit=limit, offset=offset, space_id=space_id
    )
    return [MediaPlanResponse.model_validate(p) for p in plans]


@router.post("", response_model=MediaPlanResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def create_plan(body: MediaPlanCreateRequest, ctx: AuthCtx, db: DB) -> MediaPlanResponse:
    plan = await mp_svc.create_plan(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        title=body.title, objective=body.objective,
        total_budget=body.total_budget, currency=body.currency,
        start_date=body.start_date, end_date=body.end_date,
        campaign_id=body.campaign_id, space_id=body.space_id,
        target_audience=body.target_audience,
    )
    return MediaPlanResponse.model_validate(plan)


@router.get("/{plan_id}", response_model=MediaPlanResponse)
async def get_plan(plan_id: UUID, ctx: AuthCtx, db: DB) -> MediaPlanResponse:
    return MediaPlanResponse.model_validate(await mp_svc.get_plan(db=db, plan_id=plan_id))


@router.get("/{plan_id}/calendar", response_model=MediaPlanCalendarResponse)
async def get_plan_calendar(plan_id: UUID, ctx: AuthCtx, db: DB) -> MediaPlanCalendarResponse:
    """Return the plan with its full channel/flight tree for the Gantt calendar."""
    return MediaPlanCalendarResponse.model_validate(await mp_svc.get_plan(db=db, plan_id=plan_id))


@router.post("/{plan_id}/approve", response_model=MediaPlanResponse,
             dependencies=[Depends(require_role(UserRole.manager))])
async def approve_plan(plan_id: UUID, ctx: AuthCtx, db: DB) -> MediaPlanResponse:
    return MediaPlanResponse.model_validate(
        await mp_svc.approve_plan(db=db, plan_id=plan_id, org_id=ctx.org_id, actor_id=ctx.user_id)
    )


@router.post("/{plan_id}/duplicate", response_model=MediaPlanResponse, status_code=201)
async def duplicate_plan(plan_id: UUID, ctx: AuthCtx, db: DB) -> MediaPlanResponse:
    return MediaPlanResponse.model_validate(
        await mp_svc.duplicate_plan(db=db, plan_id=plan_id, org_id=ctx.org_id, actor_id=ctx.user_id)
    )


@router.post("/{plan_id}/channels", response_model=MediaChannelResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def add_channel(
    plan_id: UUID, body: MediaChannelCreateRequest, ctx: AuthCtx, db: DB
) -> MediaChannelResponse:
    ch = await mp_svc.add_channel(
        db=db, plan_id=plan_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        channel=body.channel, allocated_budget=body.allocated_budget,
        objective_kpis=body.objective_kpis, notes=body.notes,
    )
    # A freshly-created channel has no flights yet; build the response
    # explicitly so Pydantic doesn't lazy-load the (unloaded) relationship.
    return MediaChannelResponse(
        id=ch.id,
        plan_id=ch.plan_id,
        channel=ch.channel,
        allocated_budget=ch.allocated_budget,
        objective_kpis=ch.objective_kpis,
        notes=ch.notes,
        flights=[],
    )


@router.post("/{plan_id}/channels/{channel_id}/flights",
             response_model=MediaFlightResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.manager))])
async def add_flight(
    plan_id: UUID, channel_id: UUID, body: MediaFlightCreateRequest, ctx: AuthCtx, db: DB
) -> MediaFlightResponse:
    flight = await mp_svc.add_flight(
        db=db, channel_id=channel_id, org_id=ctx.org_id, actor_id=ctx.user_id,
        title=body.title, start_date=body.start_date, end_date=body.end_date,
        budget=body.budget, placement_type=body.placement_type, creative_ref=body.creative_ref,
    )
    return MediaFlightResponse.model_validate(flight)


@router.post("/{plan_id}/export", status_code=202)
async def export_plan(
    plan_id: UUID, ctx: AuthCtx, db: DB, fmt: str = Query(default="excel")
) -> dict:
    from src.services.report import create_report_job
    from src.models.report import ReportFormat
    try:
        report_fmt = ReportFormat(fmt)
    except ValueError:
        report_fmt = ReportFormat.excel
    job = await create_report_job(
        db=db, org_id=ctx.org_id, requested_by=ctx.user_id,
        format=report_fmt,
        parameters={"entity_type": "media_plan", "entity_id": str(plan_id)},
    )
    return {"message": "Export enqueued.", "job_id": str(job.id)}
