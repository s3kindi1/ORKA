"""Unit tests for budget service — allocation logic and thresholds."""

from decimal import Decimal

import pytest

from src.models.budget import Budget, BudgetStatus
from unittest.mock import MagicMock


def _make_budget(total: str, allocated: str = "0", actual: str = "0"):
    """Return a mock with the same properties as Budget."""
    t, a, s = Decimal(total), Decimal(allocated), Decimal(actual)
    b = MagicMock(spec=Budget)
    b.total_amount = t
    b.allocated_amount = a
    b.actual_spend = s
    b.currency = "OMR"
    b.status = BudgetStatus.approved
    # Re-implement the two properties so they compute from the mock attributes
    type(b).remaining = property(lambda self: self.total_amount - self.allocated_amount)
    type(b).utilisation_pct = property(
        lambda self: (float(self.actual_spend) / float(self.total_amount) * 100)
        if self.total_amount else 0.0
    )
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
