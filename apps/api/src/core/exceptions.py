"""Application-level exceptions and FastAPI exception handlers.

Error envelope: {"error": {"code": "...", "message": "...", "details": {}}}
Stack traces and secrets are never included in responses.
"""

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base class for all application errors."""

    status_code: int = 500
    code: str = "internal_error"
    message: str = "An unexpected error occurred."

    def __init__(self, message: str | None = None, details: dict | None = None) -> None:
        self.message = message or self.__class__.message
        self.details = details or {}
        super().__init__(self.message)

    def to_response(self) -> JSONResponse:
        return JSONResponse(
            status_code=self.status_code,
            content={"error": {"code": self.code, "message": self.message, "details": self.details}},
        )


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"
    message = "The requested resource was not found."


class UnauthorizedError(AppError):
    status_code = 401
    code = "unauthorized"
    message = "Authentication required."


class ForbiddenError(AppError):
    status_code = 403
    code = "forbidden"
    message = "You do not have permission to perform this action."


class ConflictError(AppError):
    status_code = 409
    code = "conflict"
    message = "A conflict occurred with the current state."


class ValidationError(AppError):
    status_code = 422
    code = "validation_error"
    message = "The request data is invalid."


class RateLimitError(AppError):
    status_code = 429
    code = "rate_limit_exceeded"
    message = "Too many requests. Please try again later."


class InvalidCredentialsError(UnauthorizedError):
    code = "invalid_credentials"
    message = "Email or password is incorrect."


class TokenExpiredError(UnauthorizedError):
    code = "token_expired"
    message = "The token has expired."


class MFARequiredError(AppError):
    status_code = 403
    code = "mfa_required"
    message = "Multi-factor authentication is required."


class InviteExpiredError(AppError):
    status_code = 410
    code = "invite_expired"
    message = "This invite link has expired or already been used."


# ── FastAPI exception handlers ────────────────────────────────────────

async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    return exc.to_response()


async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": "http_error", "message": exc.detail, "details": {}}},
    )
