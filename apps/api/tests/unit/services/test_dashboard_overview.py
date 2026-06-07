"""Unit tests for dashboard-overview aggregation helpers."""

from datetime import datetime, timezone

from src.services.dashboard_overview import _aware, _monthly_activity


def test_aware_normalises_naive_to_utc():
    naive = datetime(2026, 1, 1)
    aware = _aware(naive)
    assert aware is not None and aware.tzinfo is not None
    assert _aware(None) is None


def test_monthly_activity_returns_six_cumulative_points():
    # Timestamps far in the past are counted in every month bucket.
    old = datetime(2000, 1, 1, tzinfo=timezone.utc)
    rows = [(old, old), (old, None)]  # 2 created, 1 approved
    out = _monthly_activity(rows)

    assert len(out) == 6
    assert all(p["created"] == 2 for p in out)
    assert all(p["approved"] == 1 for p in out)
    assert "month" in out[0]


def test_monthly_activity_excludes_future_timestamps():
    future = datetime(2999, 1, 1, tzinfo=timezone.utc)
    out = _monthly_activity([(future, future)])
    assert all(p["created"] == 0 and p["approved"] == 0 for p in out)
