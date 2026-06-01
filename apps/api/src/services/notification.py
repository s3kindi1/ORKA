"""Notification service — create, deliver, SSE, broadcast, preferences."""

import asyncio
import json
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ForbiddenError, NotFoundError
from src.models.notification import (
    Notification,
    NotificationCategory,
    NotificationPreferences,
    NotificationPriority,
)
from src.models.membership import UserRole, has_minimum_role

logger = structlog.get_logger()

# In-memory SSE subscriber registry: {org_id: {user_id: asyncio.Queue}}
# In production this would be Redis pub/sub — sufficient for Phase 2 single-instance dev.
_subscribers: dict[str, dict[str, asyncio.Queue]] = {}


async def create_notification(
    *,
    db: AsyncSession,
    org_id: UUID,
    user_id: Optional[UUID],
    type: str,
    category: NotificationCategory,
    title: str,
    body: str,
    action_url: Optional[str] = None,
    priority: NotificationPriority = NotificationPriority.medium,
) -> Notification:
    """Create and persist a notification, then push to any active SSE subscribers."""
    notif = Notification(
        org_id=org_id,
        user_id=user_id,
        type=type,
        category=category,
        title=title,
        body=body,
        action_url=action_url,
        priority=priority,
    )
    db.add(notif)
    await db.flush()

    # Push to SSE queue (best-effort; never block the request)
    await _push_to_sse(org_id=org_id, user_id=user_id, notification=notif)

    return notif


async def broadcast(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    actor_role: UserRole,
    title: str,
    body: str,
    category: NotificationCategory = NotificationCategory.system,
    priority: NotificationPriority = NotificationPriority.medium,
    action_url: Optional[str] = None,
) -> Notification:
    if not has_minimum_role(actor_role, UserRole.org_admin):
        raise ForbiddenError("Org admin required to broadcast.")

    return await create_notification(
        db=db,
        org_id=org_id,
        user_id=None,  # null = org-wide broadcast
        type="broadcast",
        category=category,
        title=title,
        body=body,
        action_url=action_url,
        priority=priority,
    )


async def list_notifications(
    *,
    db: AsyncSession,
    org_id: UUID,
    user_id: UUID,
    limit: int = 25,
    unread_only: bool = False,
) -> list[Notification]:
    """Return notifications for the user (personal + broadcast). Bounded."""
    from sqlalchemy import or_
    q = (
        select(Notification)
        .where(
            Notification.org_id == org_id,
            Notification.is_archived.is_(False),
            or_(Notification.user_id == user_id, Notification.user_id.is_(None)),
        )
        .order_by(Notification.created_at.desc())
        .limit(min(limit, 100))
    )
    if unread_only:
        q = q.where(Notification.is_read.is_(False))

    result = await db.execute(q)
    return list(result.scalars().all())


async def get_unread_count(*, db: AsyncSession, org_id: UUID, user_id: UUID) -> int:
    from sqlalchemy import func, or_
    result = await db.execute(
        select(func.count()).select_from(Notification).where(
            Notification.org_id == org_id,
            Notification.is_read.is_(False),
            Notification.is_archived.is_(False),
            or_(Notification.user_id == user_id, Notification.user_id.is_(None)),
        )
    )
    return result.scalar_one() or 0


async def mark_read(*, db: AsyncSession, notification_id: UUID, user_id: UUID) -> Notification:
    result = await db.execute(
        select(Notification).where(Notification.id == notification_id)
    )
    notif = result.scalar_one_or_none()
    if not notif:
        raise NotFoundError()
    if notif.user_id and notif.user_id != user_id:
        raise ForbiddenError()
    notif.is_read = True
    notif.read_at = datetime.now(timezone.utc)
    return notif


async def mark_all_read(*, db: AsyncSession, org_id: UUID, user_id: UUID) -> int:
    from sqlalchemy import or_
    result = await db.execute(
        update(Notification)
        .where(
            Notification.org_id == org_id,
            Notification.is_read.is_(False),
            or_(Notification.user_id == user_id, Notification.user_id.is_(None)),
        )
        .values(is_read=True, read_at=datetime.now(timezone.utc))
    )
    return result.rowcount  # type: ignore[return-value]


async def get_or_create_preferences(
    *, db: AsyncSession, user_id: UUID
) -> NotificationPreferences:
    result = await db.execute(
        select(NotificationPreferences).where(NotificationPreferences.user_id == user_id)
    )
    prefs = result.scalar_one_or_none()
    if not prefs:
        prefs = NotificationPreferences(user_id=user_id, preferences={})
        db.add(prefs)
        await db.flush()
    return prefs


# ── SSE helpers ───────────────────────────────────────────────────────

def subscribe_sse(org_id: UUID, user_id: UUID) -> asyncio.Queue:
    org_key = str(org_id)
    user_key = str(user_id)
    if org_key not in _subscribers:
        _subscribers[org_key] = {}
    q: asyncio.Queue = asyncio.Queue(maxsize=100)
    _subscribers[org_key][user_key] = q
    return q


def unsubscribe_sse(org_id: UUID, user_id: UUID) -> None:
    org_key = str(org_id)
    user_key = str(user_id)
    _subscribers.get(org_key, {}).pop(user_key, None)


async def _push_to_sse(
    org_id: UUID, user_id: Optional[UUID], notification: Notification
) -> None:
    org_key = str(org_id)
    org_subs = _subscribers.get(org_key, {})
    if not org_subs:
        return

    payload = {
        "id": str(notification.id),
        "type": notification.type,
        "category": notification.category.value,
        "title": notification.title,
        "priority": notification.priority.value,
        "action_url": notification.action_url,
    }
    data = json.dumps(payload)

    targets = (
        list(org_subs.values()) if user_id is None
        else [q for uid, q in org_subs.items() if uid == str(user_id)]
    )
    for q in targets:
        try:
            q.put_nowait(data)
        except asyncio.QueueFull:
            logger.warning("sse.queue_full", user_id=str(user_id))
