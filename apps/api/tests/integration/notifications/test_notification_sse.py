"""SSE delivery + cross-org isolation tests for the notification service (§M3).

These exercise the in-memory SSE subscriber registry and the create/push path
directly, so they need no live DB — the session is mocked at flush.
"""

import time
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from src.models.notification import NotificationCategory, NotificationPriority
from src.services import notification as notif_svc


def _mock_db() -> MagicMock:
    """A session whose .add() is a no-op and .flush() awaits cleanly."""
    db = MagicMock()
    db.add = MagicMock()
    db.flush = AsyncMock()
    return db


@pytest.mark.asyncio
async def test_notification_sse_delivery_under_3s():
    """AC-DSH/§M3: a created notification reaches the subscriber's SSE queue
    in well under the 3s critical-delivery budget."""
    org_id, user_id = uuid4(), uuid4()
    queue = notif_svc.subscribe_sse(org_id, user_id)
    try:
        start = time.perf_counter()
        await notif_svc.create_notification(
            db=_mock_db(),
            org_id=org_id,
            user_id=user_id,
            type="budget_threshold",
            category=NotificationCategory.budget,
            title="Budget at 82% utilisation",
            body="A campaign budget crossed the 80% threshold.",
            priority=NotificationPriority.critical,
        )
        # Delivery is synchronous put_nowait — assert it landed and was fast.
        assert queue.qsize() == 1
        elapsed = time.perf_counter() - start
        assert elapsed < 3.0, f"SSE delivery took {elapsed:.3f}s (budget 3s)"

        payload = queue.get_nowait()
        assert "Budget at 82% utilisation" in payload
        assert "budget" in payload
    finally:
        notif_svc.unsubscribe_sse(org_id, user_id)


@pytest.mark.asyncio
async def test_cross_org_notification_isolation():
    """§6/§M3: a notification created in Org A must never reach an Org B
    subscriber, even for an org-wide broadcast (user_id=None)."""
    org_a, org_b = uuid4(), uuid4()
    user_a, user_b = uuid4(), uuid4()
    q_a = notif_svc.subscribe_sse(org_a, user_a)
    q_b = notif_svc.subscribe_sse(org_b, user_b)
    try:
        # Broadcast to the whole of Org A.
        await notif_svc.create_notification(
            db=_mock_db(),
            org_id=org_a,
            user_id=None,
            type="announcement",
            category=NotificationCategory.system,
            title="Org A only",
            body="Confidential to Org A.",
        )

        assert q_a.qsize() == 1, "Org A subscriber should receive its own broadcast"
        assert q_b.qsize() == 0, "Org B subscriber must NOT receive Org A's notification"
    finally:
        notif_svc.unsubscribe_sse(org_a, user_a)
        notif_svc.unsubscribe_sse(org_b, user_b)


@pytest.mark.asyncio
async def test_sse_targets_specific_user_not_whole_org():
    """A user-targeted notification reaches only that user's queue, not a
    different user in the same org."""
    org_id = uuid4()
    user_target, user_other = uuid4(), uuid4()
    q_target = notif_svc.subscribe_sse(org_id, user_target)
    q_other = notif_svc.subscribe_sse(org_id, user_other)
    try:
        await notif_svc.create_notification(
            db=_mock_db(),
            org_id=org_id,
            user_id=user_target,
            type="campaign_approved",
            category=NotificationCategory.campaign,
            title="Your campaign was approved",
            body="Campaign moved to approved.",
        )
        assert q_target.qsize() == 1
        assert q_other.qsize() == 0
    finally:
        notif_svc.unsubscribe_sse(org_id, user_target)
        notif_svc.unsubscribe_sse(org_id, user_other)
