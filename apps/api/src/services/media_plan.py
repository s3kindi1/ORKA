"""Media Planning service (§M5).

Channel budgets cannot exceed plan total (enforced here + DB).
Flight dates must fall within plan dates.
Approval requires manager+ role — checked in route layer.
"""

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from src.models.media_plan import (
    MediaChannel,
    MediaFlight,
    MediaFlightStatus,
    MediaPlan,
    MediaPlanChannel,
    MediaPlanObjective,
    MediaPlanStatus,
)
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def list_plans(
    *, db: AsyncSession, org_id: UUID, limit: int = 25, offset: int = 0,
    space_id: Optional[UUID] = None,
) -> list[MediaPlan]:
    q = select(MediaPlan).where(MediaPlan.org_id == org_id)
    if space_id is not None:
        q = q.where(MediaPlan.space_id == space_id)
    result = await db.execute(
        q.options(selectinload(MediaPlan.channels))
        .limit(min(limit, 100))
        .offset(offset)
        .order_by(MediaPlan.created_at.desc())
    )
    return list(result.scalars().all())


async def get_plan(*, db: AsyncSession, plan_id: UUID) -> MediaPlan:
    result = await db.execute(
        select(MediaPlan)
        .where(MediaPlan.id == plan_id)
        .options(selectinload(MediaPlan.channels).selectinload(MediaPlanChannel.flights))
    )
    plan = result.scalar_one_or_none()
    if not plan:
        raise NotFoundError("Media plan not found.")
    return plan


async def create_plan(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    title: str,
    objective: MediaPlanObjective,
    total_budget: Decimal,
    start_date: date,
    end_date: date,
    currency: str = "OMR",
    campaign_id: Optional[UUID] = None,
    space_id: Optional[UUID] = None,
    target_audience: Optional[dict] = None,
) -> MediaPlan:
    if end_date <= start_date:
        raise ValidationError("end_date must be after start_date.")
    plan = MediaPlan(
        org_id=org_id,
        space_id=space_id,
        campaign_id=campaign_id,
        title=title,
        objective=objective,
        total_budget=total_budget,
        currency=currency,
        start_date=start_date,
        end_date=end_date,
        created_by=actor_id,
    )
    db.add(plan)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="media_plan", entity_id=plan.id,
        action="create", after={"title": title, "total_budget": str(total_budget)},
    )
    return plan


async def add_channel(
    *,
    db: AsyncSession,
    plan_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    channel: MediaChannel,
    allocated_budget: Decimal,
    objective_kpis: Optional[dict] = None,
    notes: Optional[str] = None,
) -> MediaPlanChannel:
    plan = await get_plan(db=db, plan_id=plan_id)
    new_total = plan.allocated_budget + allocated_budget
    if new_total > plan.total_budget:
        raise ConflictError(
            f"Channel allocation would exceed plan total "
            f"({new_total} > {plan.total_budget} {plan.currency})."
        )
    ch = MediaPlanChannel(
        plan_id=plan_id, channel=channel,
        allocated_budget=allocated_budget,
        objective_kpis=objective_kpis or {},
        notes=notes,
    )
    db.add(ch)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="media_plan_channel", entity_id=ch.id,
        action="create", after={"channel": channel.value, "budget": str(allocated_budget)},
    )
    return ch


async def add_flight(
    *,
    db: AsyncSession,
    channel_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    title: str,
    start_date: date,
    end_date: date,
    budget: Decimal,
    placement_type: Optional[str] = None,
    creative_ref: Optional[str] = None,
) -> MediaFlight:
    ch_result = await db.execute(
        select(MediaPlanChannel)
        .where(MediaPlanChannel.id == channel_id)
        .options(selectinload(MediaPlanChannel.plan))
    )
    ch = ch_result.scalar_one_or_none()
    if not ch:
        raise NotFoundError("Channel not found.")

    plan = ch.plan
    if start_date < plan.start_date or end_date > plan.end_date:
        raise ValidationError(
            f"Flight dates [{start_date}, {end_date}] must fall within plan "
            f"[{plan.start_date}, {plan.end_date}]."
        )
    if end_date <= start_date:
        raise ValidationError("Flight end_date must be after start_date.")

    flight = MediaFlight(
        channel_id=channel_id,
        title=title,
        placement_type=placement_type,
        start_date=start_date,
        end_date=end_date,
        budget=budget,
        creative_ref=creative_ref,
    )
    db.add(flight)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="media_flight", entity_id=flight.id,
        action="create", after={"title": title, "budget": str(budget)},
    )
    return flight


async def approve_plan(
    *, db: AsyncSession, plan_id: UUID, org_id: UUID, actor_id: UUID
) -> MediaPlan:
    plan = await get_plan(db=db, plan_id=plan_id)
    if plan.status != MediaPlanStatus.draft:
        raise ConflictError(f"Cannot approve a plan in status '{plan.status.value}'.")
    before = {"status": plan.status.value}
    plan.status = MediaPlanStatus.approved
    plan.approved_by = actor_id
    plan.approved_at = datetime.now(timezone.utc)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="media_plan", entity_id=plan_id,
        action="approve", before=before, after={"status": "approved"},
    )
    return plan


async def duplicate_plan(
    *, db: AsyncSession, plan_id: UUID, org_id: UUID, actor_id: UUID
) -> MediaPlan:
    source = await get_plan(db=db, plan_id=plan_id)
    copy = MediaPlan(
        org_id=org_id,
        title=f"{source.title} (Copy)",
        objective=source.objective,
        total_budget=source.total_budget,
        currency=source.currency,
        start_date=source.start_date,
        end_date=source.end_date,
        target_audience=source.target_audience,
        created_by=actor_id,
    )
    db.add(copy)
    await db.flush()
    for ch in source.channels:
        new_ch = MediaPlanChannel(
            plan_id=copy.id, channel=ch.channel,
            allocated_budget=ch.allocated_budget,
            objective_kpis=ch.objective_kpis,
            notes=ch.notes,
        )
        db.add(new_ch)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="media_plan", entity_id=copy.id,
        action="duplicate", after={"source_id": str(plan_id)},
    )
    return copy
