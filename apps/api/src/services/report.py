"""Report generation service — async job creation + status polling.

All exports use signed URLs (10-min expiry). Never served from a public bucket.
Generation is offloaded to Celery (§4.4).
"""

from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import NotFoundError
from src.models.report import ReportFormat, ReportJob, ReportJobStatus
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def create_report_job(
    *,
    db: AsyncSession,
    org_id: UUID,
    requested_by: UUID,
    format: ReportFormat,
    parameters: dict,
) -> ReportJob:
    """Create a report job and dispatch to Celery. Returns 202-pattern resource."""
    job = ReportJob(
        org_id=org_id,
        requested_by=requested_by,
        format=format,
        parameters=parameters,
    )
    db.add(job)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=requested_by,
        entity_type="report_job", entity_id=job.id,
        action="create", after={"format": format.value, "parameters": parameters},
    )

    try:
        from src.worker.tasks.reports import generate_report
        generate_report.delay(str(job.id), str(org_id))
    except Exception:
        # Celery broker unavailable (no Redis in dev without Docker) — job stays pending
        pass

    return job


async def get_report_job(*, db: AsyncSession, job_id: UUID, org_id: UUID) -> ReportJob:
    result = await db.execute(
        select(ReportJob).where(ReportJob.id == job_id, ReportJob.org_id == org_id)
    )
    job = result.scalar_one_or_none()
    if not job:
        raise NotFoundError("Report job not found.")
    return job


async def list_report_jobs(
    *, db: AsyncSession, org_id: UUID, limit: int = 25, offset: int = 0
) -> list[ReportJob]:
    result = await db.execute(
        select(ReportJob)
        .where(ReportJob.org_id == org_id)
        .limit(min(limit, 100))
        .offset(offset)
        .order_by(ReportJob.created_at.desc())
    )
    return list(result.scalars().all())
