"""Media Planning models (§M5)."""

import enum
from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import Date, Enum as SAEnum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class MediaPlanObjective(str, enum.Enum):
    awareness = "awareness"
    consideration = "consideration"
    conversion = "conversion"
    retention = "retention"


class MediaPlanStatus(str, enum.Enum):
    draft = "draft"
    approved = "approved"
    live = "live"
    completed = "completed"


class MediaChannel(str, enum.Enum):
    google_search = "google_search"
    google_display = "google_display"
    meta = "meta"
    tiktok = "tiktok"
    linkedin = "linkedin"
    youtube = "youtube"
    ooh = "ooh"
    print = "print"
    tv = "tv"
    radio = "radio"
    other = "other"


class MediaFlightStatus(str, enum.Enum):
    planned = "planned"
    live = "live"
    paused = "paused"
    completed = "completed"


class MediaPlan(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "media_plans"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    # Optional link to a space (§M1b/§M5). NULL = org-level plan.
    space_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("spaces.id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    campaign_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("campaigns.id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    objective: Mapped[MediaPlanObjective] = mapped_column(
        SAEnum(MediaPlanObjective, name="media_plan_objective", native_enum=True), nullable=False,
    )
    target_audience: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    total_budget: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="OMR")
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[MediaPlanStatus] = mapped_column(
        SAEnum(MediaPlanStatus, name="media_plan_status", native_enum=True),
        default=MediaPlanStatus.draft, nullable=False, index=True,
    )
    approved_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True,
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(nullable=True)
    created_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True,
    )

    channels: Mapped[list["MediaPlanChannel"]] = relationship(
        "MediaPlanChannel", back_populates="plan", cascade="all, delete-orphan",
    )

    @property
    def allocated_budget(self) -> Decimal:
        return sum((c.allocated_budget for c in self.channels), Decimal("0"))

    @property
    def remaining_budget(self) -> Decimal:
        return self.total_budget - self.allocated_budget


class MediaPlanChannel(Base, UUIDPrimaryKey):
    __tablename__ = "media_plan_channels"

    plan_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("media_plans.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    channel: Mapped[MediaChannel] = mapped_column(
        SAEnum(MediaChannel, name="media_channel", native_enum=True), nullable=False,
    )
    allocated_budget: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=Decimal("0"))
    objective_kpis: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    plan: Mapped["MediaPlan"] = relationship("MediaPlan", back_populates="channels")
    flights: Mapped[list["MediaFlight"]] = relationship(
        "MediaFlight", back_populates="channel", cascade="all, delete-orphan",
    )


class MediaFlight(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "media_flights"

    channel_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("media_plan_channels.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    placement_type: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    budget: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    creative_ref: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    actual_spend: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0"))
    status: Mapped[MediaFlightStatus] = mapped_column(
        SAEnum(MediaFlightStatus, name="media_flight_status", native_enum=True),
        default=MediaFlightStatus.planned, nullable=False, index=True,
    )

    channel: Mapped["MediaPlanChannel"] = relationship("MediaPlanChannel", back_populates="flights")
