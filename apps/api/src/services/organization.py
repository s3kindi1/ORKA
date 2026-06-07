"""Organisation management service."""

import re
import secrets
from uuid import UUID

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, NotFoundError
from src.models.hierarchy import Department
from src.models.organization import Organization, OrgPlan
from src.services.audit import write_audit_log

logger = structlog.get_logger()

_SLUG_RE = re.compile(r"[^a-z0-9-]")

# Unambiguous alphabet for workspace join codes (no 0/O/1/I).
_JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_join_code(length: int = 8) -> str:
    return "".join(secrets.choice(_JOIN_CODE_ALPHABET) for _ in range(length))


async def generate_unique_join_code(db: AsyncSession) -> str:
    """A join code not already used by another organisation."""
    for _ in range(10):
        code = generate_join_code()
        existing = await db.execute(
            select(Organization.id).where(Organization.join_code == code)
        )
        if existing.scalar_one_or_none() is None:
            return code
    return generate_join_code(12)  # vanishingly unlikely fallback


async def get_org_by_join_code(*, db: AsyncSession, code: str) -> Organization:
    """Resolve a workspace by its join code; raise if unknown."""
    normalized = code.strip().upper()
    result = await db.execute(
        select(Organization).where(Organization.join_code == normalized)
    )
    org = result.scalar_one_or_none()
    if not org:
        raise NotFoundError("Invalid workspace code.")
    return org


async def get_org(*, db: AsyncSession, org_id: UUID) -> Organization:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise NotFoundError("Organisation not found.")
    return org


async def update_org(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    name: str | None = None,
    settings: dict | None = None,
) -> Organization:
    org = await get_org(db=db, org_id=org_id)
    before = {"name": org.name, "settings": org.settings}

    if name is not None:
        org.name = name
    if settings is not None:
        # Merge (not replace) settings — JSON-Schema validation deferred to Phase 2
        org.settings = {**org.settings, **settings}

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="organization", entity_id=org_id,
        action="update", before=before,
        after={"name": org.name},
    )
    return org


async def create_department(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    name: str,
    parent_id: UUID | None = None,
) -> Department:
    if parent_id:
        parent = await db.execute(
            select(Department).where(Department.id == parent_id, Department.org_id == org_id)
        )
        if not parent.scalar_one_or_none():
            raise NotFoundError("Parent department not found.")

    dept = Department(org_id=org_id, name=name, parent_id=parent_id)
    db.add(dept)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="department", entity_id=dept.id,
        action="create", after={"name": name},
    )
    return dept


async def list_departments(*, db: AsyncSession, org_id: UUID) -> list[Department]:
    result = await db.execute(
        select(Department).where(Department.org_id == org_id).order_by(Department.name)
    )
    return list(result.scalars().all())
