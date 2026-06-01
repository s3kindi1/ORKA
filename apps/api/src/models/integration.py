"""Platform integration models — OAuth token storage and sync logs."""

import enum
from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import Enum as SAEnum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class IntegrationProvider(str, enum.Enum):
    google_analytics = "google_analytics"
    google_ads = "google_ads"
    meta_ads = "meta_ads"
    linkedin_ads = "linkedin_ads"
    tiktok_ads = "tiktok_ads"
    twitter = "twitter"
    youtube = "youtube"
    crm_generic = "crm_generic"
    erp_generic = "erp_generic"
    webhook = "webhook"


class IntegrationStatus(str, enum.Enum):
    active = "active"
    paused = "paused"
    error = "error"
    disconnected = "disconnected"


class SyncJobStatus(str, enum.Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"


class Integration(Base, UUIDPrimaryKey, TimestampMixin):
    """Org-level integration. OAuth tokens and API keys stored encrypted in JSONB."""

    __tablename__ = "integrations"
    __table_args__ = (
        UniqueConstraint("org_id", "provider", name="uq_integration_org_provider"),
    )

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider: Mapped[IntegrationProvider] = mapped_column(
        SAEnum(IntegrationProvider, name="integration_provider", native_enum=True),
        nullable=False,
    )
    status: Mapped[IntegrationStatus] = mapped_column(
        SAEnum(IntegrationStatus, name="integration_status", native_enum=True),
        default=IntegrationStatus.active,
        nullable=False,
        index=True,
    )
    # Encrypted credentials — access_token, refresh_token, account_id, etc.
    # AES-256-GCM via pgcrypto in prod; plaintext in dev (LOCAL ONLY)
    credentials: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # Provider-specific metadata: account_id, property_id, etc.
    config: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class IntegrationSyncLog(Base, UUIDPrimaryKey):
    """Immutable sync execution log per integration."""

    __tablename__ = "integration_sync_logs"

    from datetime import datetime
    from sqlalchemy import DateTime, func
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    integration_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("integrations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[SyncJobStatus] = mapped_column(
        SAEnum(SyncJobStatus, name="sync_job_status", native_enum=True),
        default=SyncJobStatus.pending,
        nullable=False,
    )
    records_synced: Mapped[int] = mapped_column(default=0, nullable=False)
    error_detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)
