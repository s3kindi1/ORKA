"""Celery application instance. Workers import this module via `celery -A src.worker.celery_app`."""

import socket
from urllib.parse import urlparse

from celery import Celery

from src.config import settings


def _broker_reachable() -> bool:
    """Quick non-blocking check — returns False if Redis is not up locally."""
    try:
        parsed = urlparse(settings.REDIS_URL)
        host = parsed.hostname or "localhost"
        port = parsed.port or 6379
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


_eager = settings.ENVIRONMENT == "development" and not _broker_reachable()

celery_app = Celery(
    "orka",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=[
        "src.worker.tasks.influencer",
        "src.worker.tasks.integrations",
        "src.worker.tasks.social",
        "src.worker.tasks.reports",
        "src.worker.tasks.onboarding",
        "src.worker.tasks.notifications",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    # Run tasks in-process when broker is unavailable (local dev without Docker/Redis)
    task_always_eager=_eager,
    task_eager_propagates=False,
)
