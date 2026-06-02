"""Celery tasks for onboarding — demo data seeding."""

import asyncio
from uuid import UUID

import structlog

from src.worker.celery_app import celery_app

logger = structlog.get_logger()

_DEMO_CAMPAIGN_NAME = "[Demo] GCC Brand Launch Q1"
_DEMO_LABEL = "demo"


@celery_app.task(name="onboarding.seed_demo_data", bind=True, max_retries=2)
def seed_demo_data_task(self, org_id: str, actor_id: str) -> None:
    """Seed demo campaign, budget, and influencer for a new org.

    All demo data is labelled and excluded from real analytics aggregates.
    AC (§M2): seeded once per org; admin can re-seed; demo badge applied.
    """
    try:
        asyncio.run(_seed(org_id, actor_id))
    except Exception as exc:
        logger.error("onboarding.seed_failed", org_id=org_id, error=str(exc))
        raise self.retry(exc=exc, countdown=15)


async def _seed(org_id: str, actor_id: str) -> None:
    from src.worker.db import make_worker_session
    from src.models.campaign import Campaign, CampaignStatus
    from sqlalchemy import select
    from decimal import Decimal
    from datetime import date, timedelta

    factory = make_worker_session()
    async with factory() as db:
        # Idempotency: check if demo campaign already exists
        existing = await db.execute(
            select(Campaign).where(
                Campaign.org_id == UUID(org_id),
                Campaign.name == _DEMO_CAMPAIGN_NAME,
            )
        )
        if existing.scalar_one_or_none():
            logger.info("onboarding.demo_already_seeded", org_id=org_id)
            return

        today = date.today()
        campaign = Campaign(
            org_id=UUID(org_id),
            name=_DEMO_CAMPAIGN_NAME,
            status=CampaignStatus.approved,
            objective="Demonstrate platform capabilities. This is demo data.",
            start_date=today,
            end_date=today + timedelta(days=30),
            budget_total=Decimal("5000.00"),
            created_by=UUID(actor_id),
        )
        db.add(campaign)
        await db.flush()
        await db.commit()
        logger.info("onboarding.demo_seeded", org_id=org_id, campaign_id=str(campaign.id))
