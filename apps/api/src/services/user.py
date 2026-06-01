"""User management service — profile, invite, suspend/delete."""

import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from src.core.security import generate_signed_token, hash_token
from src.models.invitation import Invitation
from src.models.membership import Membership, UserRole
from src.models.user import User, UserStatus
from src.services.audit import write_audit_log

logger = structlog.get_logger()

_INVITE_TTL_HOURS = 48


async def get_user_by_id(*, db: AsyncSession, user_id: UUID) -> User:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise NotFoundError("User not found.")
    return user


async def update_profile(
    *,
    db: AsyncSession,
    user: User,
    full_name: str | None = None,
    job_title: str | None = None,
    avatar_url: str | None = None,
    org_id: UUID,
    actor_id: UUID,
) -> User:
    before = {"full_name": user.full_name, "job_title": user.job_title, "avatar_url": user.avatar_url}

    if full_name is not None:
        user.full_name = full_name
    if job_title is not None:
        user.job_title = job_title
    if avatar_url is not None:
        user.avatar_url = avatar_url

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="user", entity_id=user.id,
        action="update", before=before,
        after={"full_name": user.full_name, "job_title": user.job_title},
    )
    return user


async def invite_user(
    *,
    db: AsyncSession,
    org_id: UUID,
    email: str,
    role: UserRole,
    invited_by: UUID,
    department_id: UUID | None = None,
) -> tuple[Invitation, str]:
    """Create a single-use invite. Returns (invitation, raw_token)."""

    # Check if user already a member
    existing_user = await db.execute(select(User).where(User.email == email))
    user = existing_user.scalar_one_or_none()
    if user:
        existing_mem = await db.execute(
            select(Membership).where(
                Membership.user_id == user.id, Membership.org_id == org_id
            )
        )
        if existing_mem.scalar_one_or_none():
            raise ConflictError("This user is already a member of the organisation.")

    # Invalidate any pending invites for this email+org
    pending = await db.execute(
        select(Invitation).where(
            Invitation.org_id == org_id,
            Invitation.email == email,
            Invitation.accepted_at.is_(None),
        )
    )
    for old_invite in pending.scalars().all():
        old_invite.expires_at = datetime.now(timezone.utc)  # expire immediately

    raw_token, token_hash = generate_signed_token()
    invite = Invitation(
        org_id=org_id,
        email=email,
        role=role,
        token_hash=token_hash,
        invited_by=invited_by,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=_INVITE_TTL_HOURS),
    )
    db.add(invite)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=invited_by,
        entity_type="invitation", entity_id=invite.id,
        action="create", after={"email": email, "role": role.value},
    )
    return invite, raw_token


async def accept_invite(
    *,
    db: AsyncSession,
    token: str,
    full_name: str,
    password: str,
) -> tuple[User, str, str]:
    """Create a new user from an invite token. Returns (user, access_token, refresh_token)."""
    from src.services.auth import _create_session, sign_up
    from src.core.security import hash_password as hp

    token_hash = hash_token(token)
    result = await db.execute(
        select(Invitation).where(Invitation.token_hash == token_hash)
    )
    invite = result.scalar_one_or_none()
    if not invite or not invite.is_valid:
        from src.core.exceptions import InviteExpiredError
        raise InviteExpiredError()

    # Check email not already taken
    existing = await db.execute(select(User).where(User.email == invite.email))
    if existing.scalar_one_or_none():
        raise ConflictError("An account with this email already exists.")

    user = User(
        email=invite.email,
        password_hash=hp(password),
        full_name=full_name,
        status=UserStatus.active,
    )
    db.add(user)
    await db.flush()

    membership = Membership(user_id=user.id, org_id=invite.org_id, role=invite.role)
    db.add(membership)

    invite.accepted_at = datetime.now(timezone.utc)
    await db.flush()

    access, refresh, _ = await _create_session(
        db=db, user=user, org_id=invite.org_id, role=invite.role
    )
    await write_audit_log(
        db=db, org_id=invite.org_id, actor_id=user.id,
        entity_type="invitation", entity_id=invite.id,
        action="accept", after={"user_id": str(user.id)},
    )
    return user, access, refresh


async def suspend_user(
    *, db: AsyncSession, user_id: UUID, org_id: UUID, actor_id: UUID
) -> User:
    user = await get_user_by_id(db=db, user_id=user_id)
    if str(user_id) == str(actor_id):
        raise ForbiddenError("You cannot suspend your own account.")
    before_status = user.status.value
    user.status = UserStatus.suspended
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="user", entity_id=user_id,
        action="suspend", before={"status": before_status}, after={"status": "suspended"},
    )
    return user


async def delete_user(
    *, db: AsyncSession, user_id: UUID, org_id: UUID, actor_id: UUID
) -> None:
    user = await get_user_by_id(db=db, user_id=user_id)
    if str(user_id) == str(actor_id):
        raise ForbiddenError("You cannot delete your own account.")
    user.status = UserStatus.deleted
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="user", entity_id=user_id,
        action="delete", before={"status": "active"}, after={"status": "deleted"},
    )
