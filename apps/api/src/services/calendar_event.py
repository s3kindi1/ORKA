"""Service layer for the shared team campaign calendar."""

from datetime import date
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ForbiddenError, NotFoundError
from src.models.calendar_event import CalendarEvent, CalendarEventType
from src.models.membership import UserRole, has_minimum_role
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def list_events(
    *, db: AsyncSession, org_id: UUID, start: date, end: date, limit: int = 500
) -> list[CalendarEvent]:
    """All events overlapping the [start, end] window for the org.

    Overlap test: event.start_date <= end AND event.end_date >= start.
    Index-backed by (org_id, start_date, end_date). Bounded by `limit`.
    """
    result = await db.execute(
        select(CalendarEvent)
        .where(
            CalendarEvent.org_id == org_id,
            CalendarEvent.start_date <= end,
            CalendarEvent.end_date >= start,
        )
        .order_by(CalendarEvent.start_date)
        .limit(limit)
    )
    return list(result.scalars().all())


async def create_event(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    title: str,
    event_type: CalendarEventType,
    start_date: date,
    end_date: date,
    all_day: bool = True,
    campaign_id: Optional[UUID] = None,
    notes: Optional[str] = None,
    color: Optional[str] = None,
) -> CalendarEvent:
    event = CalendarEvent(
        org_id=org_id,
        title=title,
        event_type=event_type,
        start_date=start_date,
        end_date=end_date,
        all_day=all_day,
        campaign_id=campaign_id,
        notes=notes,
        color=color,
        created_by=actor_id,
    )
    db.add(event)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="calendar_event", entity_id=event.id,
        action="create",
        after={"title": title, "start_date": str(start_date), "type": event_type.value},
    )
    logger.info("calendar_event.created", event_id=str(event.id), org_id=str(org_id))
    return event


async def delete_event(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID, actor_role: UserRole, event_id: UUID
) -> None:
    """Delete an event. Allowed for the creator, or manager and above."""
    result = await db.execute(
        select(CalendarEvent).where(
            CalendarEvent.id == event_id, CalendarEvent.org_id == org_id
        )
    )
    event = result.scalar_one_or_none()
    if not event:
        raise NotFoundError("Calendar event not found.")

    if str(event.created_by) != str(actor_id) and not has_minimum_role(actor_role, UserRole.manager):
        raise ForbiddenError("You can only delete events you created (managers may delete any).")

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="calendar_event", entity_id=event_id,
        action="delete", before={"title": event.title, "start_date": str(event.start_date)},
    )
    await db.delete(event)
    logger.info("calendar_event.deleted", event_id=str(event_id), org_id=str(org_id))
