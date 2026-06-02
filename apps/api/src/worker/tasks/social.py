"""Celery tasks for social intelligence — crisis threshold checks."""

import asyncio
from uuid import UUID

import structlog

from src.worker.celery_app import celery_app

logger = structlog.get_logger()


@celery_app.task(name="social.check_crisis_threshold")
def check_crisis_threshold(topic_id: str, org_id: str) -> None:
    asyncio.run(_check_and_alert(topic_id, org_id))


async def _check_and_alert(topic_id: str, org_id: str) -> None:
    from src.worker.db import make_worker_session
    from src.services.social import get_sentiment_summary
    from src.services.notification import create_notification
    from src.models.notification import NotificationCategory, NotificationPriority

    factory = make_worker_session()
    async with factory() as db:
        summary = await get_sentiment_summary(
            db=db, org_id=UUID(org_id), topic_id=UUID(topic_id), days=1
        )
        if summary["is_crisis"]:
            await create_notification(
                db=db,
                org_id=UUID(org_id),
                user_id=None,  # broadcast to org
                type="social.crisis_detected",
                category=NotificationCategory.social,
                title="Crisis sentiment detected",
                body=(
                    f"Negative sentiment for topic has reached "
                    f"{summary['negative_pct']}% over the last 24 hours."
                ),
                action_url=f"/social/topics/{topic_id}",
                priority=NotificationPriority.critical,
            )
            await db.commit()
            logger.warning("social.crisis_detected", topic_id=topic_id, pct=summary["negative_pct"])
