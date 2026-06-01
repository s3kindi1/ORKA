"""Integration framework — connect, disconnect, trigger sync (202 + job pattern)."""

from datetime import datetime, timezone
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, NotFoundError
from src.models.integration import Integration, IntegrationProvider, IntegrationStatus, IntegrationSyncLog, SyncJobStatus
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def connect_integration(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    provider: IntegrationProvider,
    credentials: dict,
    config: dict,
) -> Integration:
    """Store integration credentials (org-scoped). Returns the integration record."""
    # Check if already connected
    existing = await db.execute(
        select(Integration).where(
            Integration.org_id == org_id, Integration.provider == provider
        )
    )
    integration = existing.scalar_one_or_none()

    if integration:
        # Update existing
        integration.credentials = credentials
        integration.config = config
        integration.status = IntegrationStatus.active
        integration.error_message = None
    else:
        integration = Integration(
            org_id=org_id,
            provider=provider,
            credentials=credentials,
            config=config,
        )
        db.add(integration)

    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="integration", entity_id=integration.id,
        action="connect", after={"provider": provider.value},
    )
    return integration


async def disconnect_integration(
    *, db: AsyncSession, integration_id: UUID, org_id: UUID, actor_id: UUID
) -> None:
    result = await db.execute(select(Integration).where(Integration.id == integration_id))
    integration = result.scalar_one_or_none()
    if not integration:
        raise NotFoundError("Integration not found.")

    integration.status = IntegrationStatus.disconnected
    integration.credentials = {}
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="integration", entity_id=integration_id,
        action="disconnect",
    )


async def trigger_sync(
    *, db: AsyncSession, integration_id: UUID, org_id: UUID
) -> IntegrationSyncLog:
    """Enqueue a background sync job. Returns a sync log record (202 pattern).

    The actual sync runs in Celery; the client polls the sync log for status.
    Anything > ~200ms or external → Celery (§4.4).
    """
    result = await db.execute(select(Integration).where(Integration.id == integration_id))
    integration = result.scalar_one_or_none()
    if not integration:
        raise NotFoundError("Integration not found.")
    if integration.status != IntegrationStatus.active:
        raise ConflictError(f"Integration is {integration.status.value}, not active.")

    log = IntegrationSyncLog(
        integration_id=integration_id,
        org_id=org_id,
        status=SyncJobStatus.pending,
    )
    db.add(log)
    await db.flush()

    # Dispatch to Celery — returns immediately (202 pattern)
    from src.worker.tasks.integrations import run_integration_sync
    run_integration_sync.delay(str(integration_id), str(log.id), str(org_id))

    return log


async def list_integrations(*, db: AsyncSession, org_id: UUID) -> list[Integration]:
    result = await db.execute(
        select(Integration).where(Integration.org_id == org_id)
        .order_by(Integration.created_at.desc())
    )
    return list(result.scalars().all())


async def get_sync_log(*, db: AsyncSession, log_id: UUID) -> IntegrationSyncLog:
    result = await db.execute(select(IntegrationSyncLog).where(IntegrationSyncLog.id == log_id))
    log = result.scalar_one_or_none()
    if not log:
        raise NotFoundError("Sync log not found.")
    return log
