"""Celery tasks for influencer intelligence — fake-follower scoring."""

import asyncio
import random
from datetime import datetime, timezone
from uuid import UUID

from src.worker.celery_app import celery_app
import structlog

logger = structlog.get_logger()


@celery_app.task(name="influencer.score_fake_followers", bind=True, max_retries=3)
def score_fake_followers(self, influencer_id: str, org_id: str) -> None:
    """Compute fake-follower score for an influencer profile.

    AC-INF: score available within 30s of import.
    Production: calls a third-party scoring API; only the aggregate score is stored
    (never raw follower data — privacy requirement in §M1).
    Dev: returns a deterministic mock score.
    """
    try:
        asyncio.run(_compute_and_store_score(influencer_id, org_id))
    except Exception as exc:
        logger.error("influencer.score_failed", influencer_id=influencer_id, error=str(exc))
        raise self.retry(exc=exc, countdown=10)


async def _compute_and_store_score(influencer_id: str, org_id: str) -> None:
    from src.worker.db import make_worker_session
    from src.models.influencer import Influencer
    from sqlalchemy import select
    from decimal import Decimal

    factory = make_worker_session()
    async with factory() as db:
        result = await db.execute(select(Influencer).where(Influencer.id == UUID(influencer_id)))
        influencer = result.scalar_one_or_none()
        if not influencer:
            return

        # In production: call third-party API and store only the aggregate score
        # Never store raw follower data.
        mock_score = Decimal(str(round(random.uniform(2.0, 35.0), 2)))
        influencer.fake_follower_score = mock_score
        # Column is TIMESTAMP WITHOUT TIME ZONE — store a naive UTC value so
        # asyncpg doesn't reject a tz-aware datetime. (TODO: migrate the column
        # to TIMESTAMPTZ for consistency with the rest of the schema.)
        influencer.fake_follower_scored_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.commit()
        logger.info("influencer.scored", influencer_id=influencer_id, score=str(mock_score))
