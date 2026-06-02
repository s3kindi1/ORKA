"""Notification Centre routes — list, mark-read, preferences, SSE stream, broadcast."""

import asyncio
from datetime import time
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from src.core.exceptions import ValidationError
from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.notification import (
    BroadcastRequest,
    NotificationPreferencesUpdate,
    NotificationResponse,
)
from src.services import notification as notif_svc

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[NotificationResponse])
async def list_notifications(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
    unread_only: bool = Query(default=False),
) -> list[NotificationResponse]:
    notifs = await notif_svc.list_notifications(
        db=db, org_id=ctx.org_id, user_id=ctx.user_id,
        limit=limit, unread_only=unread_only,
    )
    return [NotificationResponse.model_validate(n) for n in notifs]


@router.get("/unread-count")
async def unread_count(ctx: AuthCtx, db: DB) -> dict:
    count = await notif_svc.get_unread_count(db=db, org_id=ctx.org_id, user_id=ctx.user_id)
    return {"count": count}


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_read(notification_id: UUID, ctx: AuthCtx, db: DB) -> NotificationResponse:
    n = await notif_svc.mark_read(db=db, notification_id=notification_id, user_id=ctx.user_id)
    return NotificationResponse.model_validate(n)


@router.post("/read-all", response_model=MessageResponse)
async def mark_all_read(ctx: AuthCtx, db: DB) -> MessageResponse:
    count = await notif_svc.mark_all_read(db=db, org_id=ctx.org_id, user_id=ctx.user_id)
    return MessageResponse(message=f"Marked {count} notifications as read.")


@router.get("/preferences")
async def get_preferences(ctx: AuthCtx, db: DB) -> dict:
    prefs = await notif_svc.get_or_create_preferences(db=db, user_id=ctx.user_id)
    return {"preferences": prefs.preferences,
            "quiet_hours_start": str(prefs.quiet_hours_start) if prefs.quiet_hours_start else None,
            "quiet_hours_end": str(prefs.quiet_hours_end) if prefs.quiet_hours_end else None}


def _parse_quiet_hour(value: str | None) -> time | None:
    """Parse an 'HH:MM' string into a time; empty/None clears the value."""
    if not value:
        return None
    try:
        hh, mm = value.split(":")[:2]
        return time(hour=int(hh), minute=int(mm))
    except (ValueError, TypeError) as exc:
        raise ValidationError(f"Invalid time '{value}'; expected HH:MM.") from exc


@router.put("/preferences", response_model=MessageResponse)
async def update_preferences(
    body: NotificationPreferencesUpdate, ctx: AuthCtx, db: DB
) -> MessageResponse:
    prefs = await notif_svc.get_or_create_preferences(db=db, user_id=ctx.user_id)
    if body.preferences:
        prefs.preferences = {**prefs.preferences, **body.preferences}
    prefs.quiet_hours_start = _parse_quiet_hour(body.quiet_hours_start)
    prefs.quiet_hours_end = _parse_quiet_hour(body.quiet_hours_end)
    return MessageResponse(message="Preferences updated.")


@router.post("/broadcast", response_model=MessageResponse,
             dependencies=[Depends(require_role(UserRole.org_admin))])
async def broadcast(body: BroadcastRequest, ctx: AuthCtx, db: DB) -> MessageResponse:
    await notif_svc.broadcast(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id, actor_role=ctx.role,
        title=body.title, body=body.body,
        category=body.category, priority=body.priority, action_url=body.action_url,
    )
    return MessageResponse(message="Broadcast sent.")


@router.get("/stream")
async def notification_stream(ctx: AuthCtx) -> StreamingResponse:
    """Server-Sent Events stream. Drops on token expiry.
    Frontend falls back to GET /notifications polling every 30s if this fails.
    """
    q = notif_svc.subscribe_sse(ctx.org_id, ctx.user_id)

    async def event_generator():
        try:
            # Send an initial ping so the client knows the stream is live
            yield "event: ping\ndata: connected\n\n"
            while True:
                try:
                    data = await asyncio.wait_for(q.get(), timeout=30.0)
                    yield f"event: notification\ndata: {data}\n\n"
                except asyncio.TimeoutError:
                    # Keepalive comment every 30 s — prevents proxy timeouts
                    yield ": keepalive\n\n"
        finally:
            notif_svc.unsubscribe_sse(ctx.org_id, ctx.user_id)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
