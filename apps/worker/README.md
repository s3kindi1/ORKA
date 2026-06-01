# Worker

The Celery worker **shares the API Docker image** (`infra/docker/Dockerfile.api`).

In `docker-compose.yml`, the `worker` service uses the same image with a different command:
```
celery -A src.worker.celery_app worker --loglevel=info
```

Task modules are registered in `apps/api/src/worker/celery_app.py` and populated starting Phase 2.
