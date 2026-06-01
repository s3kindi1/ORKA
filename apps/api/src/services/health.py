from dataclasses import dataclass

from src.config import settings


@dataclass(frozen=True)
class HealthStatus:
    status: str
    version: str
    environment: str


def get_health_status() -> HealthStatus:
    """Return the current API health status. O(1)."""
    return HealthStatus(
        status="ok",
        version=settings.API_VERSION,
        environment=settings.ENVIRONMENT,
    )
