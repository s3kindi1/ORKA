"""Spaces — hierarchical workspace/budget containers (§M1b).

A space groups campaigns, budgets, team members, and media plans. Spaces can
nest (parent_space_id) and carry their own budget with category allocations.
"""

import enum
from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import (
    CHAR,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class SpaceVisibility(str, enum.Enum):
    private = "private"
    public = "public"


class SpaceMemberRole(str, enum.Enum):
    viewer = "viewer"
    contributor = "contributor"
    manager = "manager"
    lead = "lead"


class SpaceBudgetPeriod(str, enum.Enum):
    quarterly = "quarterly"
    annual = "annual"
    custom = "custom"


class SpaceBudgetStatus(str, enum.Enum):
    draft = "draft"
    approved = "approved"
    active = "active"
    closed = "closed"


class Space(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "spaces"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    visibility: Mapped[SpaceVisibility] = mapped_column(
        SAEnum(SpaceVisibility, name="space_visibility", native_enum=True),
        nullable=False, default=SpaceVisibility.private,
    )
    # Hierarchical: a space may nest under a parent space.
    parent_space_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("spaces.id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    owner_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
    )
    created_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
    )
    archived_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )

    def __repr__(self) -> str:
        return f"<Space id={self.id} name={self.name!r} org={self.org_id}>"


class SpaceMember(Base):
    __tablename__ = "space_members"

    # Composite primary key (user ↔ space).
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
    )
    space_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("spaces.id", ondelete="CASCADE"),
        primary_key=True, index=True,
    )
    role: Mapped[SpaceMemberRole] = mapped_column(
        SAEnum(SpaceMemberRole, name="space_member_role", native_enum=True),
        nullable=False, default=SpaceMemberRole.viewer,
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default="now()", nullable=False,
    )
    invited_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True,
    )
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    display_name: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class SpaceBudget(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "space_budgets"

    space_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("spaces.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    period: Mapped[SpaceBudgetPeriod] = mapped_column(
        SAEnum(SpaceBudgetPeriod, name="space_budget_period", native_enum=True),
        nullable=False, default=SpaceBudgetPeriod.quarterly,
    )
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False, default="OMR")
    allocated_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    spent_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    status: Mapped[SpaceBudgetStatus] = mapped_column(
        SAEnum(SpaceBudgetStatus, name="space_budget_status", native_enum=True),
        nullable=False, default=SpaceBudgetStatus.draft,
    )
    approved_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True,
    )
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class BudgetAllocation(Base, UUIDPrimaryKey):
    __tablename__ = "budget_allocations"

    space_budget_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("space_budgets.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    # e.g. "paid_media", "content", "influencer"
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    allocated_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    spent_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=0)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
