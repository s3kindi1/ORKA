"""FastAPI dependencies: auth, RBAC, DB with RLS context."""

from collections.abc import AsyncGenerator
from typing import Annotated
from uuid import UUID

import jwt
import structlog
from fastapi import Depends, Header
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ForbiddenError, TokenExpiredError, UnauthorizedError
from src.core.security import decode_access_token
from src.db.session import get_db
from src.models.membership import UserRole, has_minimum_role

logger = structlog.get_logger()


class AuthContext:
    """Parsed, validated JWT payload attached to the current request."""

    def __init__(self, user_id: UUID, org_id: UUID, role: UserRole) -> None:
        self.user_id = user_id
        self.org_id = org_id
        self.role = role
        self.is_super_admin = role == UserRole.super_admin


async def _parse_bearer_token(authorization: str | None) -> AuthContext | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.removeprefix("Bearer ")
    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise TokenExpiredError()
    except jwt.PyJWTError:
        return None

    if payload.get("type") != "access":
        return None

    try:
        return AuthContext(
            user_id=UUID(payload["sub"]),
            org_id=UUID(payload["org"]),
            role=UserRole(payload["role"]),
        )
    except (KeyError, ValueError):
        return None


async def get_auth_context_optional(
    authorization: Annotated[str | None, Header()] = None,
) -> AuthContext | None:
    """Optional auth — returns None for unauthenticated requests."""
    return await _parse_bearer_token(authorization)


async def get_auth_context(
    ctx: Annotated[AuthContext | None, Depends(get_auth_context_optional)],
) -> AuthContext:
    """Required auth — raises 401 if token is missing or invalid."""
    if ctx is None:
        raise UnauthorizedError()
    return ctx


async def get_db_with_rls(
    ctx: Annotated[AuthContext, Depends(get_auth_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AsyncGenerator[AsyncSession, None]:
    """DB session with RLS context set for the current user's organisation.

    Uses PostgreSQL set_config() with is_local=true so the setting is scoped
    to the current transaction and released automatically on commit/rollback.
    """
    if ctx.is_super_admin:
        # Super-admin bypass: RLS policy checks this flag
        await db.execute(
            text("SELECT set_config('app.bypass_rls', 'true', true)")
        )
    else:
        await db.execute(
            text("SELECT set_config('app.current_org', :org_id, true)"),
            {"org_id": str(ctx.org_id)},
        )
    yield db


# ── RBAC factory ─────────────────────────────────────────────────────

def require_role(minimum: UserRole):
    """Return a dependency that enforces a minimum role level."""

    async def _check(ctx: Annotated[AuthContext, Depends(get_auth_context)]) -> AuthContext:
        if not has_minimum_role(ctx.role, minimum):
            raise ForbiddenError(
                f"This action requires the '{minimum.value}' role or higher."
            )
        return ctx

    return _check


# Convenient pre-built role dependencies
RequireOrgAdmin = Depends(require_role(UserRole.org_admin))
RequireManager = Depends(require_role(UserRole.manager))
RequireAnalyst = Depends(require_role(UserRole.analyst))
RequireFinance = Depends(require_role(UserRole.finance))
RequireSuperAdmin = Depends(require_role(UserRole.super_admin))

# Type aliases for route signatures
AuthCtx = Annotated[AuthContext, Depends(get_auth_context)]
OptionalAuthCtx = Annotated[AuthContext | None, Depends(get_auth_context_optional)]
DBWithRLS = Annotated[AsyncSession, Depends(get_db_with_rls)]
DB = Annotated[AsyncSession, Depends(get_db)]
