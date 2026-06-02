"""Report job routes — async export generation (§M4)."""

from uuid import UUID

from fastapi import APIRouter, Query

from src.core.dependencies import DB, AuthCtx
from src.schemas.report import ReportJobCreateRequest, ReportJobResponse
from src.services import report as report_svc

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("", response_model=ReportJobResponse, status_code=202)
async def create_report(body: ReportJobCreateRequest, ctx: AuthCtx, db: DB) -> ReportJobResponse:
    """Enqueue a report export. Returns 202 + job_id; client polls for completion."""
    job = await report_svc.create_report_job(
        db=db, org_id=ctx.org_id, requested_by=ctx.user_id,
        format=body.format, parameters=body.parameters,
    )
    return ReportJobResponse.model_validate(job)


@router.get("/{job_id}", response_model=ReportJobResponse)
async def get_report_job(job_id: UUID, ctx: AuthCtx, db: DB) -> ReportJobResponse:
    """Poll report job status. Returns download_url once status=completed."""
    job = await report_svc.get_report_job(db=db, job_id=job_id, org_id=ctx.org_id)
    return ReportJobResponse.model_validate(job)


@router.get("", response_model=list[ReportJobResponse])
async def list_reports(
    ctx: AuthCtx, db: DB,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[ReportJobResponse]:
    jobs = await report_svc.list_report_jobs(db=db, org_id=ctx.org_id, limit=limit, offset=offset)
    return [ReportJobResponse.model_validate(j) for j in jobs]
