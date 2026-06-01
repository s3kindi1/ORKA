"""Request/response logging middleware. Redacts sensitive fields before output."""

import time
import uuid
from collections.abc import Callable
from typing import Any

import structlog
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

logger = structlog.get_logger()

_REDACTED = "[REDACTED]"
_SENSITIVE_HEADERS = frozenset(
    {
        "authorization",
        "set-cookie",
        "cookie",
        "x-api-key",
        "x-auth-token",
    }
)


def _scrub_headers(headers: dict[str, str]) -> dict[str, str]:
    return {
        k: _REDACTED if k.lower() in _SENSITIVE_HEADERS else v
        for k, v in headers.items()
    }


def _scrub_body(obj: Any, depth: int = 0) -> Any:
    """Recursively redact sensitive keys from a decoded JSON body."""
    _SENSITIVE_KEYS = frozenset(
        {"password", "token", "secret", "private_key", "access_token", "refresh_token"}
    )
    if depth > 8:
        return obj
    if isinstance(obj, dict):
        return {
            k: _REDACTED if k.lower() in _SENSITIVE_KEYS else _scrub_body(v, depth + 1)
            for k, v in obj.items()
        }
    if isinstance(obj, list):
        return [_scrub_body(item, depth + 1) for item in obj[:10]]
    return obj


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:  # type: ignore[override]
        request_id = str(uuid.uuid4())
        start = time.perf_counter()

        log = logger.bind(
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            client=request.client.host if request.client else "unknown",
        )

        log.info("request.started")

        try:
            response: Response = await call_next(request)
        except Exception as exc:  # noqa: BLE001
            log.exception("request.error", error=str(exc))
            raise

        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        log.info(
            "request.completed",
            status_code=response.status_code,
            duration_ms=duration_ms,
        )

        response.headers["X-Request-ID"] = request_id
        return response
