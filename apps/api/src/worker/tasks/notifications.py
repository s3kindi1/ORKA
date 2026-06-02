"""Celery tasks for notification delivery and budget alerts."""

import asyncio
from uuid import UUID

import structlog

from src.worker.celery_app import celery_app

logger = structlog.get_logger()


@celery_app.task(name="notifications.budget_alert", bind=True, max_retries=3)
def trigger_budget_alert(self, budget_id: str, org_id: str, utilisation_pct: float) -> None:
    """Fire a budget utilisation alert when a budget crosses the 80% threshold.

    Runs as a Celery background task so it doesn't block the allocation request.
    """
    try:
        asyncio.run(_send_budget_alert(budget_id, org_id, utilisation_pct))
    except Exception as exc:
        logger.error("budget_alert.failed", budget_id=budget_id, error=str(exc))
        raise self.retry(exc=exc, countdown=30)


async def _send_budget_alert(budget_id: str, org_id: str, utilisation_pct: float) -> None:
    from src.worker.db import make_worker_session
    from src.models.budget import Budget
    from src.models.notification import NotificationCategory, NotificationPriority
    from src.services.notification import create_notification
    from sqlalchemy import select

    factory = make_worker_session()
    async with factory() as db:
        result = await db.execute(select(Budget).where(Budget.id == UUID(budget_id)))
        budget = result.scalar_one_or_none()
        if not budget:
            return

        await create_notification(
            db=db,
            org_id=UUID(org_id),
            user_id=budget.created_by,
            type="budget.threshold_80",
            category=NotificationCategory.budget,
            title="Budget utilisation alert",
            body=(
                f"Budget '{budget.name}' has reached "
                f"{utilisation_pct:.1f}% utilisation "
                f"({budget.actual_spend} / {budget.total_amount} {budget.currency})."
            ),
            action_url=f"/budgets/{budget_id}",
            priority=NotificationPriority.high,
        )
        await db.commit()
        logger.info("budget_alert.sent", budget_id=budget_id, utilisation_pct=utilisation_pct)
