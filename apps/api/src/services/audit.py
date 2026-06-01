"""Audit log writer — called from every mutation in the service layer."""

from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.models.audit_log import AuditLog


async def write_audit_log(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID | None,
    entity_type: str,
    entity_id: UUID | None = None,
    action: str,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
) -> None:
    """Append an immutable audit record. O(1), fire-and-forget within the request transaction."""
    log = AuditLog(
        org_id=org_id,
        actor_id=actor_id,
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        before=before,
        after=after,
    )
    db.add(log)
    # flush (not commit) — commits with the parent transaction
    await db.flush()
