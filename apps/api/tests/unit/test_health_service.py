"""Unit tests for the health service — no I/O required."""

from src.config import settings
from src.services.health import HealthStatus, get_health_status


def test_get_health_status_returns_ok() -> None:
    result = get_health_status()
    assert result.status == "ok"


def test_get_health_status_returns_correct_version() -> None:
    result = get_health_status()
    assert result.version == settings.API_VERSION


def test_get_health_status_returns_environment() -> None:
    result = get_health_status()
    assert result.environment == settings.ENVIRONMENT


def test_health_status_is_frozen() -> None:
    result = get_health_status()
    assert isinstance(result, HealthStatus)
    # dataclass(frozen=True) — mutation should raise
    import pytest
    with pytest.raises(Exception):
        result.status = "broken"  # type: ignore[misc]
