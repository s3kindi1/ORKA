"""Celery application instance. Workers import this module via `celery -A src.worker.celery_app`."""

from celery import Celery

from src.config import settings

celery_app = Celery(
    "orka",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=[],  # task modules registered here in later phases
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)
