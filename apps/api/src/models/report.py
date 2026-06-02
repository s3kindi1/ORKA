"""Report job model — async export generation."""

import enum
from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import DateTime as _DT, Enum as SAEnum, ForeignKey, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, UUIDPrimaryKey


class ReportFormat(str, enum.Enum):
    pdf = "pdf"
    excel = "excel"
    pptx = "pptx"


class ReportJobStatus(str, enum.Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"


class ReportJob(Base, UUIDPrimaryKey):
    __tablename__ = "report_jobs"

    created_at: Mapped[datetime] = mapped_column(
        _DT(timezone=True), server_default=func.now(), nullable=False, index=True,
    )

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    requested_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True,
    )
    format: Mapped[ReportFormat] = mapped_column(
        SAEnum(ReportFormat, name="report_format", native_enum=True), nullable=False,
    )
    status: Mapped[ReportJobStatus] = mapped_column(
        SAEnum(ReportJobStatus, name="report_job_status", native_enum=True),
        default=ReportJobStatus.pending, nullable=False, index=True,
    )
    # entity_type: campaign | dashboard | media_plan; entity_id; date_range; filters
    parameters: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # Signed GCS URL set on completion (10-min expiry)
    download_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    error_detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(_DT(timezone=True), nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(_DT(timezone=True), nullable=True)
