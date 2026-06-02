"""Onboarding scaffold tables — full UX in Phase 4, tables created in Phase 1."""

import enum
from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Enum as SAEnum, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class OnboardingStatus(str, enum.Enum):
    in_progress = "in_progress"
    completed = "completed"
    skipped_all = "skipped_all"


class OnboardingChecklist(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "onboarding_checklists"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    steps: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class UserOnboardingProgress(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "user_onboarding_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "checklist_id", name="uq_onboarding_user_checklist"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    checklist_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("onboarding_checklists.id", ondelete="CASCADE"),
        nullable=False,
    )
    completed_steps: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    skipped_steps: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    current_step: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[OnboardingStatus] = mapped_column(
        SAEnum(OnboardingStatus, name="onboarding_status", native_enum=True),
        default=OnboardingStatus.in_progress,
        nullable=False,
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class ProductTour(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "product_tours"
    __table_args__ = (
        UniqueConstraint("page_key", name="uq_product_tour_page_key"),
    )

    page_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    steps: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class UserTourView(Base):
    __tablename__ = "user_tour_views"
    __table_args__ = (
        UniqueConstraint("user_id", "tour_id", name="uq_user_tour_view"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    tour_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("product_tours.id", ondelete="CASCADE"),
        primary_key=True,
    )
    tour_version: Mapped[int] = mapped_column(Integer, nullable=False)
    dismissed_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)
