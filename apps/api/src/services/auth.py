"""Authentication service — sign-up, sign-in, token refresh, logout, password reset, magic link."""

import re
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.core.exceptions import (
    ConflictError,
    InvalidCredentialsError,
    MFARequiredError,
    TokenExpiredError,
    UnauthorizedError,
)
from src.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    generate_signed_token,
    hash_password,
    hash_refresh_token,
    hash_token,
    verify_password,
)
from src.models.membership import Membership, UserRole
from src.models.organization import Organization
from src.models.session_model import UserSession
from src.models.user import User, UserStatus
from src.services.audit import write_audit_log
from src.services.mfa import verify_totp

logger = structlog.get_logger()

_SLUG_RE = re.compile(r"[^a-z0-9-]")


def _slugify(name: str) -> str:
    return _SLUG_RE.sub("-", name.lower().strip())[:128].strip("-")


async def sign_up(
    *,
    db: AsyncSession,
    email: str,
    password: str,
    full_name: str,
    account_type: str = "admin",
    org_name: str | None = None,
    join_code: str | None = None,
) -> tuple[User, Organization, str, str]:
    """Create a user and either a new workspace (admin) or join an existing one
    via its join code (member). Returns (user, org, access_token, refresh_token).
    """
    from src.services import organization as org_svc

    # Uniqueness check (CITEXT handles case)
    existing = await db.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none():
        raise ConflictError("An account with this email already exists.")

    if account_type == "member":
        # Join an existing workspace by its code → least-privilege role.
        if not join_code:
            raise ConflictError("A workspace code is required to join.")
        org = await org_svc.get_org_by_join_code(db=db, code=join_code)
        role = UserRole.viewer
    else:
        # Create a new workspace → creator is its admin.
        if not org_name:
            raise ConflictError("A workspace name is required.")
        slug = _slugify(org_name)
        slug_check = await db.execute(select(Organization).where(Organization.slug == slug))
        if slug_check.scalar_one_or_none():
            slug = f"{slug}-{secrets.token_hex(4)}"
        org = Organization(
            name=org_name,
            slug=slug,
            settings={},
            join_code=await org_svc.generate_unique_join_code(db),
        )
        db.add(org)
        await db.flush()  # get org.id
        role = UserRole.org_admin

    # Create user
    user = User(
        email=email,
        password_hash=hash_password(password),
        full_name=full_name,
        status=UserStatus.active,
    )
    db.add(user)
    await db.flush()  # get user.id

    # Create membership with the role derived from the chosen path
    membership = Membership(user_id=user.id, org_id=org.id, role=role)
    db.add(membership)
    await db.flush()

    access, refresh, session = await _create_session(db=db, user=user, org_id=org.id, role=role)

    await write_audit_log(
        db=db,
        org_id=org.id,
        actor_id=user.id,
        entity_type="user",
        entity_id=user.id,
        action="create",
        after={"email": email, "org": org.name, "role": role.value, "via": account_type},
    )

    logger.info("user.signed_up", user_id=str(user.id), org_id=str(org.id), role=role.value)
    return user, org, access, refresh


async def sign_in(
    *,
    db: AsyncSession,
    email: str,
    password: str,
    mfa_code: str | None = None,
    device_info: dict | None = None,
) -> tuple[str, str]:
    """Return (access_token, refresh_token) on success."""

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if not user or not user.password_hash or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError()

    if user.status != UserStatus.active:
        raise InvalidCredentialsError("This account is not active.")

    if user.mfa_enabled:
        if not mfa_code:
            raise MFARequiredError()
        if not verify_totp(user.mfa_secret or "", mfa_code):
            raise MFARequiredError("Invalid MFA code.")

    # Load the user's primary membership for this request
    mem_result = await db.execute(
        select(Membership).where(Membership.user_id == user.id).limit(1)
    )
    membership = mem_result.scalar_one_or_none()
    if not membership:
        raise InvalidCredentialsError("No active organisation membership found.")

    access, refresh, _ = await _create_session(
        db=db,
        user=user,
        org_id=membership.org_id,
        role=membership.role,
        device_info=device_info,
    )
    logger.info("user.signed_in", user_id=str(user.id))
    return access, refresh


async def refresh_tokens(*, db: AsyncSession, refresh_token: str) -> tuple[str, str]:
    """Rotate refresh token. Returns (new_access, new_refresh)."""
    try:
        payload = decode_refresh_token(refresh_token)
    except Exception:
        raise UnauthorizedError("Invalid refresh token.")

    token_hash = hash_refresh_token(refresh_token)
    result = await db.execute(
        select(UserSession).where(UserSession.refresh_token_hash == token_hash)
    )
    session = result.scalar_one_or_none()
    if not session or not session.is_active:
        raise UnauthorizedError("Session not found or revoked.")

    # Revoke old session
    session.revoked_at = datetime.now(timezone.utc)
    await db.flush()

    # Load user + membership
    user_result = await db.execute(select(User).where(User.id == UUID(payload["sub"])))
    user = user_result.scalar_one_or_none()
    if not user or user.status != UserStatus.active:
        raise UnauthorizedError()

    mem_result = await db.execute(
        select(Membership).where(
            Membership.user_id == user.id,
            Membership.org_id == UUID(payload.get("org") or str(user.id)),  # fallback
        ).limit(1)
    )
    # Re-derive org from the old access token payload can't be relied on; use session's user
    mem_result2 = await db.execute(
        select(Membership).where(Membership.user_id == user.id).limit(1)
    )
    membership = mem_result2.scalar_one_or_none()
    if not membership:
        raise UnauthorizedError()

    access, refresh, _ = await _create_session(
        db=db, user=user, org_id=membership.org_id, role=membership.role
    )
    return access, refresh


async def logout(*, db: AsyncSession, refresh_token: str) -> None:
    """Revoke the session associated with the refresh token."""
    token_hash = hash_refresh_token(refresh_token)
    result = await db.execute(
        select(UserSession).where(UserSession.refresh_token_hash == token_hash)
    )
    session = result.scalar_one_or_none()
    if session:
        session.revoked_at = datetime.now(timezone.utc)


async def initiate_password_reset(*, db: AsyncSession, email: str) -> str | None:
    """Generate reset token. Returns the raw token (to be emailed). Returns None silently if email unknown."""
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        return None  # Don't reveal whether the email exists

    raw_token, token_hash = generate_signed_token()
    # Store in user record temporarily — a dedicated password_reset_tokens table
    # would be cleaner; for Phase 1 we embed it in the user's mfa_secret field
    # using a prefix to distinguish from MFA secrets.
    # TODO Phase 4: create dedicated password_reset_tokens table.
    user.mfa_secret = f"pwreset:{token_hash}"
    return raw_token


async def complete_password_reset(
    *, db: AsyncSession, token: str, new_password: str
) -> None:
    """Validate token and set new password."""
    from src.core.security import hash_token as ht
    token_hash = ht(token)

    result = await db.execute(
        select(User).where(User.mfa_secret == f"pwreset:{token_hash}")
    )
    user = result.scalar_one_or_none()
    if not user:
        raise UnauthorizedError("Invalid or expired reset token.")

    user.password_hash = hash_password(new_password)
    user.mfa_secret = None  # clear the reset token


async def initiate_magic_link(*, db: AsyncSession, email: str) -> str | None:
    """Generate magic-link token. Returns None silently if email unknown."""
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        return None

    raw_token, token_hash = generate_signed_token()
    user.mfa_secret = f"magic:{token_hash}"
    return raw_token


async def verify_magic_link(*, db: AsyncSession, token: str) -> tuple[str, str]:
    """Exchange magic-link token for JWT pair."""
    from src.core.security import hash_token as ht
    token_hash = ht(token)

    result = await db.execute(
        select(User).where(User.mfa_secret == f"magic:{token_hash}")
    )
    user = result.scalar_one_or_none()
    if not user:
        raise UnauthorizedError("Invalid or expired magic link.")

    user.mfa_secret = None  # single-use

    mem_result = await db.execute(
        select(Membership).where(Membership.user_id == user.id).limit(1)
    )
    membership = mem_result.scalar_one_or_none()
    if not membership:
        raise UnauthorizedError()

    access, refresh, _ = await _create_session(
        db=db, user=user, org_id=membership.org_id, role=membership.role
    )
    return access, refresh


# ── Internal helpers ─────────────────────────────────────────────────

async def _create_session(
    *,
    db: AsyncSession,
    user: User,
    org_id: UUID,
    role: UserRole,
    device_info: dict | None = None,
) -> tuple[str, str, UserSession]:
    session_id = uuid4()
    access = create_access_token(user.id, org_id, role.value)
    refresh = create_refresh_token(user.id, session_id)
    refresh_hash = hash_refresh_token(refresh)

    session = UserSession(
        id=session_id,
        user_id=user.id,
        refresh_token_hash=refresh_hash,
        device_info=device_info or {},
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(session)
    await db.flush()

    return access, refresh, session
