"""FastAPI application entry point."""

import structlog
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src.api.v1.ai import router as ai_router
from src.api.v1.calendar_events import router as calendar_router
from src.api.v1.spaces import router as spaces_router
from src.api.v1.dashboards import router as dashboard_router
from src.api.v1.dashboard_overview import router as dashboard_overview_router
from src.api.v1.media_plans import router as media_plan_router
from src.api.v1.onboarding import router as onboarding_router
from src.api.v1.reports import router as report_router
from src.api.v1.auth import router as auth_router
from src.api.v1.budgets import router as budget_router
from src.api.v1.campaigns import router as campaign_router
from src.api.v1.health import router as health_router
from src.api.v1.influencers import router as influencer_router
from src.api.v1.integrations import router as integration_router
from src.api.v1.notifications import router as notification_router
from src.api.v1.organizations import router as org_router
from src.api.v1.settings import router as settings_router
from src.api.v1.social import router as social_router
from src.api.v1.users import router as user_router
from src.config import settings
from src.core.exceptions import AppError, app_error_handler, http_exception_handler
from src.middleware.logging import RequestLoggingMiddleware

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.JSONRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(20),
    context_class=dict,
    logger_factory=structlog.PrintLoggerFactory(),
)

app = FastAPI(
    title="ORKA API",
    version=settings.API_VERSION,
    docs_url="/api/docs" if not settings.is_production else None,
    redoc_url="/api/redoc" if not settings.is_production else None,
    openapi_url="/api/openapi.json" if not settings.is_production else None,
)

# ── Middleware ────────────────────────────────────────────────────────
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.APP_DOMAIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Exception handlers ────────────────────────────────────────────────
app.add_exception_handler(AppError, app_error_handler)  # type: ignore[arg-type]
app.add_exception_handler(HTTPException, http_exception_handler)  # type: ignore[arg-type]


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    structlog.get_logger().exception("unhandled_exception", exc_type=type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "internal_error", "message": "An unexpected error occurred.", "details": {}}},
    )


# ── Routers ───────────────────────────────────────────────────────────
app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(user_router, prefix="/api/v1")
app.include_router(org_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")
app.include_router(campaign_router, prefix="/api/v1")
app.include_router(budget_router, prefix="/api/v1")
app.include_router(notification_router, prefix="/api/v1")
app.include_router(ai_router, prefix="/api/v1")
app.include_router(influencer_router, prefix="/api/v1")
app.include_router(integration_router, prefix="/api/v1")
app.include_router(social_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
app.include_router(dashboard_overview_router, prefix="/api/v1")
app.include_router(onboarding_router, prefix="/api/v1")
app.include_router(media_plan_router, prefix="/api/v1")
app.include_router(report_router, prefix="/api/v1")
app.include_router(calendar_router, prefix="/api/v1")
app.include_router(spaces_router, prefix="/api/v1")
