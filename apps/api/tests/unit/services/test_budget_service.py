"""Unit tests for budget service — allocation logic and thresholds."""

from decimal import Decimal

import pytest

from src.models.budget import Budget, BudgetStatus


def _make_budget(total: str, allocated: str = "0", actual: str = "0") -> Budget:
    b = Budget.__new__(Budget)
    b.total_amount = Decimal(total)
    b.allocated_amount = Decimal(allocated)
    b.actual_spend = Decimal(actual)
    b.currency = "OMR"
    b.status = BudgetStatus.approved
    return b


class TestBudgetProperties:
    def test_remaining_is_total_minus_allocated(self):
        b = _make_budget("1000", "300")
        assert b.remaining == Decimal("700")

    def test_remaining_is_zero_when_fully_allocated(self):
        b = _make_budget("500", "500")
        assert b.remaining == Decimal("0")

    def test_utilisation_pct_zero_when_no_spend(self):
        b = _make_budget("1000", "0", "0")
        assert b.utilisation_pct == 0.0

    def test_utilisation_pct_correct(self):
        b = _make_budget("1000", "0", "800")
        assert b.utilisation_pct == pytest.approx(80.0)

    def test_utilisation_pct_zero_when_total_is_zero(self):
        b = _make_budget("0", "0", "0")
        assert b.utilisation_pct == 0.0


class TestAllocationGuard:
    def test_check_constraint_name_exists(self):
        """The DB check constraint must be named for reliable downgrade."""
        from src.models.budget import Budget
        constraints = [c.name for c in Budget.__table_args__
                       if hasattr(c, 'name')]
        assert "ck_budget_allocated_lte_total" in constraints
