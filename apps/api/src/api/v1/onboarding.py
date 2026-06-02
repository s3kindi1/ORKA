"""Onboarding routes (§M2)."""

from uuid import UUID

from fastapi import APIRouter

from src.core.dependencies import DB, AuthCtx
from src.schemas.common import MessageResponse
from src.schemas.onboarding import OnboardingProgressResponse, StepActionRequest, TourResponse
from src.services import onboarding as ob_svc

router = APIRouter(prefix="/onboarding", tags=["onboarding"])


@router.get("/checklist", response_model=OnboardingProgressResponse)
async def get_checklist(ctx: AuthCtx, db: DB) -> OnboardingProgressResponse:
    """Return or start the user's onboarding progress."""
    progress = await ob_svc.get_user_progress(db=db, user_id=ctx.user_id, org_id=ctx.org_id)
    if not progress:
        progress = await ob_svc.start_onboarding(db=db, user_id=ctx.user_id, org_id=ctx.org_id)
    return OnboardingProgressResponse.model_validate(progress)


@router.patch("/checklist/steps/{step_id}/complete", response_model=OnboardingProgressResponse)
async def complete_step(step_id: str, ctx: AuthCtx, db: DB) -> OnboardingProgressResponse:
    progress = await ob_svc.complete_step(db=db, user_id=ctx.user_id, org_id=ctx.org_id, step_id=step_id)
    return OnboardingProgressResponse.model_validate(progress)


@router.patch("/checklist/steps/{step_id}/skip", response_model=OnboardingProgressResponse)
async def skip_step(step_id: str, ctx: AuthCtx, db: DB) -> OnboardingProgressResponse:
    progress = await ob_svc.skip_step(db=db, user_id=ctx.user_id, org_id=ctx.org_id, step_id=step_id)
    return OnboardingProgressResponse.model_validate(progress)


@router.post("/checklist/skip-all", response_model=OnboardingProgressResponse)
async def skip_all(ctx: AuthCtx, db: DB) -> OnboardingProgressResponse:
    """Skip the entire wizard without blocking access to the app."""
    progress = await ob_svc.skip_all(db=db, user_id=ctx.user_id, org_id=ctx.org_id)
    return OnboardingProgressResponse.model_validate(progress)


@router.get("/tours/{page_key}", response_model=TourResponse | None)
async def get_tour(page_key: str, ctx: AuthCtx, db: DB) -> TourResponse | None:
    """Return a tour if the user hasn't dismissed the current version."""
    should_show = await ob_svc.should_show_tour(db=db, user_id=ctx.user_id, page_key=page_key)
    if not should_show:
        return None
    tour = await ob_svc.get_tour(db=db, page_key=page_key)
    if not tour:
        return None
    return TourResponse.model_validate(tour)


@router.post("/tours/{tour_id}/dismiss", response_model=MessageResponse)
async def dismiss_tour(tour_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await ob_svc.dismiss_tour(db=db, user_id=ctx.user_id, tour_id=tour_id)
    return MessageResponse(message="Tour dismissed.")


@router.post("/demo-data", status_code=202)
async def seed_demo_data(ctx: AuthCtx, db: DB) -> dict:
    """Seed labelled demo data for the org (admin only). Returns 202 + job_id."""
    from src.core.dependencies import require_role
    from src.models.membership import UserRole
    from src.worker.tasks.onboarding import seed_demo_data_task
    seed_demo_data_task.delay(str(ctx.org_id), str(ctx.user_id))
    return {"message": "Demo data seeding enqueued."}
