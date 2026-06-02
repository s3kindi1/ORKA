from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel

from src.models.report import ReportFormat, ReportJobStatus


class ReportJobCreateRequest(BaseModel):
    format: ReportFormat
    parameters: dict = {}


class ReportJobResponse(BaseModel):
    id: UUID
    org_id: UUID
    requested_by: Optional[UUID]
    format: ReportFormat
    status: ReportJobStatus
    download_url: Optional[str]
    error_detail: Optional[str]
    completed_at: Optional[datetime]
    expires_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}
