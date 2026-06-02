"""Onboarding service (§M2) — checklist progress, tours, demo data seeding."""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import NotFoundError
from src.models.onboarding import (
    OnboardingChecklist,
    OnboardingStatus,
    ProductTour,
    UserOnboardingProgress,
    UserTourView,
)

logger = structlog.get_logger()

_DEFAULT_STEPS = [
    {"id": "profile", "label": "Complete your profile", "required": True},
    {"id": "org", "label": "Set up your organisation", "required": True},
    {"id": "invite", "label": "Invite a teammate", "required": False},
    {"id": "campaign", "label": "Create your first campaign", "required": True},
    {"id": "integration", "label": "Connect an integration", "required": False},
]


# ── Checklist ─────────────────────────────────────────────────────────────

async def get_or_create_default_checklist(*, db: AsyncSession, org_id: UUID) -> OnboardingChecklist:
    result = await db.execute(
        select(OnboardingChecklist).where(
            OnboardingChecklist.org_id == org_id, OnboardingChecklist.is_default.is_(True)
        )
    )
    checklist = result.scalar_one_or_none()
    if not checklist:
        checklist = OnboardingChecklist(
            org_id=org_id, name="Getting Started", steps=_DEFAULT_STEPS, is_default=True
        )
        db.add(checklist)
        await db.flush()
    return checklist


async def get_user_progress(
    *, db: AsyncSession, user_id: UUID, org_id: UUID
) -> Optional[UserOnboardingProgress]:
    checklist = await get_or_create_default_checklist(db=db, org_id=org_id)
    result = await db.execute(
        select(UserOnboardingProgress).where(
            UserOnboardingProgress.user_id == user_id,
            UserOnboardingProgress.checklist_id == checklist.id,
        )
    )
    return result.scalar_one_or_none()


async def start_onboarding(*, db: AsyncSession, user_id: UUID, org_id: UUID) -> UserOnboardingProgress:
    """Called on first login. Idempotent — returns existing progress if already started."""
    existing = await get_user_progress(db=db, user_id=user_id, org_id=org_id)
    if existing:
        return existing

    checklist = await get_or_create_default_checklist(db=db, org_id=org_id)
    first_step = checklist.steps[0]["id"] if checklist.steps else None
    progress = UserOnboardingProgress(
        user_id=user_id,
        checklist_id=checklist.id,
        current_step=first_step,
        started_at=datetime.now(timezone.utc),
    )
    db.add(progress)
    await db.flush()
    return progress


async def complete_step(
    *, db: AsyncSession, user_id: UUID, org_id: UUID, step_id: str
) -> UserOnboardingProgress:
    progress = await get_user_progress(db=db, user_id=user_id, org_id=org_id)
    if not progress:
        progress = await start_onboarding(db=db, user_id=user_id, org_id=org_id)

    if step_id not in progress.completed_steps:
        progress.completed_steps = [*progress.completed_steps, step_id]

    checklist = await get_or_create_default_checklist(db=db, org_id=org_id)
    all_required = [s["id"] for s in checklist.steps if s.get("required")]
    if all(s in progress.completed_steps for s in all_required):
        progress.status = OnboardingStatus.completed
        progress.completed_at = datetime.now(timezone.utc)

    return progress


async def skip_step(
    *, db: AsyncSession, user_id: UUID, org_id: UUID, step_id: str
) -> UserOnboardingProgress:
    progress = await get_user_progress(db=db, user_id=user_id, org_id=org_id)
    if not progress:
        progress = await start_onboarding(db=db, user_id=user_id, org_id=org_id)

    if step_id not in progress.skipped_steps:
        progress.skipped_steps = [*progress.skipped_steps, step_id]
    return progress


async def skip_all(*, db: AsyncSession, user_id: UUID, org_id: UUID) -> UserOnboardingProgress:
    progress = await get_user_progress(db=db, user_id=user_id, org_id=org_id)
    if not progress:
        progress = await start_onboarding(db=db, user_id=user_id, org_id=org_id)
    progress.status = OnboardingStatus.skipped_all
    return progress


# ── Product tours ─────────────────────────────────────────────────────────

async def get_tour(*, db: AsyncSession, page_key: str) -> Optional[ProductTour]:
    result = await db.execute(
        select(ProductTour).where(
            ProductTour.page_key == page_key, ProductTour.is_active.is_(True)
        )
    )
    return result.scalar_one_or_none()


async def should_show_tour(*, db: AsyncSession, user_id: UUID, page_key: str) -> bool:
    """Return True if the user hasn't dismissed the current version of this tour."""
    tour = await get_tour(db=db, page_key=page_key)
    if not tour:
        return False

    result = await db.execute(
        select(UserTourView).where(
            UserTourView.user_id == user_id,
            UserTourView.tour_id == tour.id,
        )
    )
    view = result.scalar_one_or_none()
    if not view:
        return True
    # Re-show if tour version has been bumped since last dismissal
    return view.tour_version < tour.version


async def dismiss_tour(*, db: AsyncSession, user_id: UUID, tour_id: UUID) -> None:
    result = await db.execute(
        select(ProductTour).where(ProductTour.id == tour_id)
    )
    tour = result.scalar_one_or_none()
    if not tour:
        raise NotFoundError("Tour not found.")

    view_result = await db.execute(
        select(UserTourView).where(
            UserTourView.user_id == user_id, UserTourView.tour_id == tour_id
        )
    )
    view = view_result.scalar_one_or_none()
    if view:
        view.tour_version = tour.version
        view.dismissed_at = datetime.now(timezone.utc)
    else:
        db.add(UserTourView(
            user_id=user_id,
            tour_id=tour_id,
            tour_version=tour.version,
            dismissed_at=datetime.now(timezone.utc),
        ))
    await db.flush()
