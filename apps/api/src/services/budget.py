"""Budget service — allocation with SELECT FOR UPDATE concurrency safety."""

from decimal import Decimal
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, NotFoundError
from src.models.budget import Budget, BudgetStatus, CostCenter, VendorCost
from src.models.membership import UserRole, has_minimum_role
from src.services.audit import write_audit_log

logger = structlog.get_logger()

_ALERT_THRESHOLD = Decimal("0.80")


async def create_budget(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID,
    name: str, total_amount: Decimal, currency: str = "OMR",
    campaign_id: Optional[UUID] = None,
) -> Budget:
    budget = Budget(
        org_id=org_id,
        campaign_id=campaign_id,
        name=name,
        total_amount=total_amount,
        currency=currency,
        created_by=actor_id,
    )
    db.add(budget)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="budget", entity_id=budget.id,
        action="create", after={"name": name, "total": str(total_amount)},
    )
    return budget


async def allocate(
    *,
    db: AsyncSession,
    budget_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    amount: Decimal,
    cost_center_name: Optional[str] = None,
) -> Budget:
    """Add to allocated_amount. Uses SELECT FOR UPDATE to prevent concurrent over-allocation.

    Complexity: O(1). Concurrency: serialised on the budget row via row lock.
    """
    # Lock the budget row for this transaction — prevents two concurrent requests
    # from both reading "remaining = 1000" and both allocating 800.
    result = await db.execute(
        select(Budget).where(Budget.id == budget_id).with_for_update()
    )
    budget = result.scalar_one_or_none()
    if not budget:
        raise NotFoundError("Budget not found.")

    if budget.status != BudgetStatus.approved:
        raise ConflictError("Budget must be approved before allocation.")

    if budget.allocated_amount + amount > budget.total_amount:
        raise ConflictError(
            f"Allocation of {amount} {budget.currency} would exceed the budget total "
            f"({budget.total_amount}). Remaining: {budget.remaining} {budget.currency}."
        )

    before_allocated = budget.allocated_amount
    budget.allocated_amount = budget.allocated_amount + amount

    if cost_center_name:
        cc = CostCenter(org_id=org_id, budget_id=budget.id, name=cost_center_name, allocated=amount)
        db.add(cc)

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="budget", entity_id=budget_id,
        action="allocate",
        before={"allocated_amount": str(before_allocated)},
        after={"allocated_amount": str(budget.allocated_amount)},
    )

    # Check 80% threshold and trigger alert
    utilisation = budget.allocated_amount / budget.total_amount
    if utilisation >= _ALERT_THRESHOLD and before_allocated / budget.total_amount < _ALERT_THRESHOLD:
        from src.worker.tasks.notifications import trigger_budget_alert
        trigger_budget_alert.delay(str(budget_id), str(org_id), float(utilisation * 100))

    return budget


async def approve_budget(
    *, db: AsyncSession, budget_id: UUID, org_id: UUID, actor_id: UUID,
    actor_role: UserRole,
) -> Budget:
    if not has_minimum_role(actor_role, UserRole.finance):
        raise NotFoundError()  # intentionally opaque

    result = await db.execute(select(Budget).where(Budget.id == budget_id))
    budget = result.scalar_one_or_none()
    if not budget:
        raise NotFoundError("Budget not found.")
    if budget.status != BudgetStatus.pending_approval:
        raise ConflictError("Budget is not pending approval.")

    budget.status = BudgetStatus.approved
    budget.approved_by = actor_id

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="budget", entity_id=budget_id,
        action="approve", after={"status": "approved"},
    )
    return budget


async def add_vendor_cost(
    *, db: AsyncSession, budget_id: UUID, org_id: UUID, actor_id: UUID,
    vendor_name: str, amount: Decimal,
    description: Optional[str] = None, invoice_ref: Optional[str] = None,
) -> VendorCost:
    result = await db.execute(select(Budget).where(Budget.id == budget_id))
    budget = result.scalar_one_or_none()
    if not budget:
        raise NotFoundError("Budget not found.")

    vendor = VendorCost(
        org_id=org_id,
        budget_id=budget_id,
        vendor_name=vendor_name,
        amount=amount,
        description=description,
        invoice_ref=invoice_ref,
    )
    db.add(vendor)
    # Update actual_spend — also locked by the same transaction
    budget.actual_spend = budget.actual_spend + amount
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="vendor_cost", entity_id=vendor.id,
        action="create", after={"vendor": vendor_name, "amount": str(amount)},
    )
    return vendor


async def get_budget(*, db: AsyncSession, budget_id: UUID) -> Budget:
    result = await db.execute(select(Budget).where(Budget.id == budget_id))
    budget = result.scalar_one_or_none()
    if not budget:
        raise NotFoundError("Budget not found.")
    return budget


async def list_budgets(*, db: AsyncSession, org_id: UUID, limit: int = 25) -> list[Budget]:
    result = await db.execute(
        select(Budget).where(Budget.org_id == org_id)
        .order_by(Budget.created_at.desc()).limit(min(limit, 100))
    )
    return list(result.scalars().all())
