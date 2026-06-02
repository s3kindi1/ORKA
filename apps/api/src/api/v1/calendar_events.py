"""Shared team campaign calendar routes."""

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Query

from src.core.dependencies import DB, AuthCtx
from src.schemas.calendar_event import CalendarEventCreate, CalendarEventResponse
from src.schemas.common import MessageResponse
from src.services import calendar_event as cal_svc

router = APIRouter(prefix="/calendar-events", tags=["calendar"])


@router.get("", response_model=list[CalendarEventResponse])
async def list_events(
    ctx: AuthCtx,
    db: DB,
    start: date = Query(..., description="window start (inclusive)"),
    end: date = Query(..., description="window end (inclusive)"),
) -> list[CalendarEventResponse]:
    events = await cal_svc.list_events(db=db, org_id=ctx.org_id, start=start, end=end)
    return [CalendarEventResponse.model_validate(e) for e in events]


@router.post("", response_model=CalendarEventResponse, status_code=201)
async def create_event(
    body: CalendarEventCreate, ctx: AuthCtx, db: DB
) -> CalendarEventResponse:
    # Collaborative calendar — any authenticated member can book a slot.
    assert body.end_date is not None  # set by the schema validator
    event = await cal_svc.create_event(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        title=body.title, event_type=body.event_type,
        start_date=body.start_date, end_date=body.end_date,
        all_day=body.all_day, campaign_id=body.campaign_id,
        notes=body.notes, color=body.color,
    )
    return CalendarEventResponse.model_validate(event)


@router.delete("/{event_id}", response_model=MessageResponse)
async def delete_event(event_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await cal_svc.delete_event(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        actor_role=ctx.role, event_id=event_id,
    )
    return MessageResponse(message="Event deleted.")
