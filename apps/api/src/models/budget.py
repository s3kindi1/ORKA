import enum
from decimal import Decimal
from typing import Optional
from uuid import UUID

from sqlalchemy import CheckConstraint, Enum as SAEnum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class BudgetStatus(str, enum.Enum):
    draft = "draft"
    pending_approval = "pending_approval"
    approved = "approved"


class VendorCostStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    paid = "paid"


class Budget(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "budgets"
    __table_args__ = (
        # DB-level guard: allocated_amount must never exceed total_amount
        CheckConstraint("allocated_amount <= total_amount", name="ck_budget_allocated_lte_total"),
    )

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    campaign_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("campaigns.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    allocated_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0")
    )
    actual_spend: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0")
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="OMR")
    status: Mapped[BudgetStatus] = mapped_column(
        SAEnum(BudgetStatus, name="budget_status", native_enum=True),
        default=BudgetStatus.draft,
        nullable=False,
    )
    approved_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # relationships
    campaign: Mapped[Optional["Campaign"]] = relationship(  # type: ignore[name-defined]
        "Campaign", back_populates="budgets"
    )
    cost_centers: Mapped[list["CostCenter"]] = relationship(
        "CostCenter", back_populates="budget", cascade="all, delete-orphan"
    )
    vendor_costs: Mapped[list["VendorCost"]] = relationship(
        "VendorCost", back_populates="budget", cascade="all, delete-orphan"
    )

    @property
    def remaining(self) -> Decimal:
        return self.total_amount - self.allocated_amount

    @property
    def utilisation_pct(self) -> float:
        if self.total_amount == 0:
            return 0.0
        return float(self.actual_spend / self.total_amount * 100)


class CostCenter(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "cost_centers"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    budget_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("budgets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    allocated: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    actual_spend: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0")
    )
    budget: Mapped["Budget"] = relationship("Budget", back_populates="cost_centers")


class VendorCost(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "vendor_costs"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    budget_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("budgets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    vendor_name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    invoice_ref: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    status: Mapped[VendorCostStatus] = mapped_column(
        SAEnum(VendorCostStatus, name="vendor_cost_status", native_enum=True),
        default=VendorCostStatus.pending,
        nullable=False,
    )
    budget: Mapped["Budget"] = relationship("Budget", back_populates="vendor_costs")
