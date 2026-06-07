"""Service layer for Spaces, members, budgets, allocations (§M1b).

Access model:
- VIEW a space: a space member, OR the space is public (same org), OR org admin+.
- MANAGE a space (members, budget): space role manager/lead, OR org admin+.
RLS already scopes every query to the caller's org.
"""

from decimal import Decimal
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ForbiddenError, NotFoundError, ValidationError
from src.models.membership import UserRole, has_minimum_role
from src.models.space import (
    BudgetAllocation,
    Space,
    SpaceBudget,
    SpaceMember,
    SpaceMemberRole,
    SpaceVisibility,
)
from src.services.audit import write_audit_log

logger = structlog.get_logger()


# ── Access helpers ────────────────────────────────────────────────────

async def _get_membership(
    db: AsyncSession, space_id: UUID, user_id: UUID
) -> Optional[SpaceMember]:
    res = await db.execute(
        select(SpaceMember).where(
            SpaceMember.space_id == space_id, SpaceMember.user_id == user_id
        )
    )
    return res.scalar_one_or_none()


async def is_space_member(*, db: AsyncSession, space_id: UUID, user_id: UUID) -> bool:
    return await _get_membership(db, space_id, user_id) is not None


async def _get_space(db: AsyncSession, space_id: UUID) -> Space:
    res = await db.execute(
        select(Space).where(Space.id == space_id, Space.archived_at.is_(None))
    )
    space = res.scalar_one_or_none()
    if not space:
        raise NotFoundError("Space not found.")
    return space


def _is_org_admin(role: UserRole) -> bool:
    return has_minimum_role(role, UserRole.org_admin)


async def get_space_for_read(
    *, db: AsyncSession, space_id: UUID, user_id: UUID, actor_role: UserRole
) -> Space:
    """Fetch a space the caller is allowed to see; private+non-member → 404."""
    space = await _get_space(db, space_id)
    if space.visibility == SpaceVisibility.public or _is_org_admin(actor_role):
        return space
    if await _get_membership(db, space_id, user_id):
        return space
    # Don't leak existence of a private space to non-members.
    raise NotFoundError("Space not found.")


async def _assert_can_manage(
    db: AsyncSession, space_id: UUID, user_id: UUID, actor_role: UserRole
) -> None:
    if _is_org_admin(actor_role):
        return
    m = await _get_membership(db, space_id, user_id)
    if m and m.role in (SpaceMemberRole.manager, SpaceMemberRole.lead):
        return
    raise ForbiddenError("Manager or lead role on this space is required.")


# ── Spaces ────────────────────────────────────────────────────────────

async def create_space(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID, name: str,
    description: Optional[str], visibility: SpaceVisibility,
    parent_space_id: Optional[UUID],
) -> Space:
    if parent_space_id:
        await _get_space(db, parent_space_id)  # validate parent exists in org
    space = Space(
        org_id=org_id, name=name, description=description, visibility=visibility,
        parent_space_id=parent_space_id, owner_id=actor_id, created_by=actor_id,
    )
    db.add(space)
    await db.flush()
    # Creator becomes a space lead.
    db.add(SpaceMember(space_id=space.id, user_id=actor_id, role=SpaceMemberRole.lead))
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space",
        entity_id=space.id, action="create", after={"name": name, "visibility": visibility.value},
    )
    logger.info("space.created", space_id=str(space.id), org_id=str(org_id))
    return space


async def list_spaces(
    *, db: AsyncSession, org_id: UUID, user_id: UUID, actor_role: UserRole, limit: int = 100
) -> list[tuple[Space, int, bool]]:
    """Spaces visible to the caller, each with its member count and whether the
    caller is a member. Private spaces are only listed if the caller is a member
    (or org admin)."""
    member_count = (
        select(SpaceMember.space_id, func.count().label("cnt"))
        .group_by(SpaceMember.space_id)
        .subquery()
    )
    q = (
        select(Space, func.coalesce(member_count.c.cnt, 0))
        .outerjoin(member_count, member_count.c.space_id == Space.id)
        .where(Space.org_id == org_id, Space.archived_at.is_(None))
    )
    if not _is_org_admin(actor_role):
        # public, OR private spaces where the user is a member
        member_space_ids = select(SpaceMember.space_id).where(SpaceMember.user_id == user_id)
        q = q.where(
            or_(Space.visibility == SpaceVisibility.public, Space.id.in_(member_space_ids))
        )
    q = q.order_by(Space.created_at.desc()).limit(min(limit, 100))
    res = await db.execute(q)

    my_space_ids = set(
        (await db.execute(select(SpaceMember.space_id).where(SpaceMember.user_id == user_id)))
        .scalars()
        .all()
    )
    return [(row[0], int(row[1]), row[0].id in my_space_ids) for row in res.all()]


async def update_space(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID,
    actor_role: UserRole, **fields,
) -> Space:
    space = await _get_space(db, space_id)
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    for k, v in fields.items():
        if v is not None:
            setattr(space, k, v)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space",
        entity_id=space_id, action="update", after=fields,
    )
    return space


async def archive_space(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole
) -> None:
    from datetime import datetime, timezone

    space = await _get_space(db, space_id)
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    space.archived_at = datetime.now(timezone.utc)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space",
        entity_id=space_id, action="archive",
    )


# ── Members ───────────────────────────────────────────────────────────

async def add_member(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole,
    user_id: UUID, role: SpaceMemberRole, display_name: Optional[str], avatar_url: Optional[str],
) -> SpaceMember:
    await _get_space(db, space_id)
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    if await _get_membership(db, space_id, user_id):
        raise ValidationError("User is already a member of this space.")
    m = SpaceMember(
        space_id=space_id, user_id=user_id, role=role,
        invited_by=actor_id, display_name=display_name, avatar_url=avatar_url,
    )
    db.add(m)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space_member",
        entity_id=space_id, action="add_member", after={"user_id": str(user_id), "role": role.value},
    )
    return m


async def list_members(
    *, db: AsyncSession, space_id: UUID, user_id: UUID, actor_role: UserRole, limit: int = 500
) -> list[SpaceMember]:
    await get_space_for_read(db=db, space_id=space_id, user_id=user_id, actor_role=actor_role)
    res = await db.execute(
        select(SpaceMember).where(SpaceMember.space_id == space_id).limit(min(limit, 1000))
    )
    return list(res.scalars().all())


async def remove_member(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole,
    target_user_id: UUID,
) -> None:
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    m = await _get_membership(db, space_id, target_user_id)
    if not m:
        raise NotFoundError("Member not found in this space.")
    await db.delete(m)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space_member",
        entity_id=space_id, action="remove_member", before={"user_id": str(target_user_id)},
    )


async def join_space(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole,
    role: SpaceMemberRole = SpaceMemberRole.contributor,
) -> SpaceMember:
    """Self-join: add the caller as a member. Allowed for public spaces or org
    admins; private spaces require an explicit invite. Idempotent."""
    from src.models.user import User

    space = await _get_space(db, space_id)
    if not (space.visibility == SpaceVisibility.public or _is_org_admin(actor_role)):
        raise ForbiddenError("This space is private — ask a manager to add you.")

    existing = await _get_membership(db, space_id, actor_id)
    if existing:
        return existing  # already a member

    user = (await db.execute(select(User).where(User.id == actor_id))).scalar_one_or_none()
    display_name = (user.full_name or user.email) if user else None
    m = SpaceMember(
        space_id=space_id, user_id=actor_id, role=role,
        invited_by=actor_id, display_name=display_name,
    )
    db.add(m)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space_member",
        entity_id=space_id, action="join", after={"role": role.value},
    )
    logger.info("space.joined", space_id=str(space_id), user_id=str(actor_id))
    return m


async def leave_space(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID
) -> None:
    """Self-leave: remove the caller's own membership."""
    m = await _get_membership(db, space_id, actor_id)
    if not m:
        raise NotFoundError("You are not a member of this space.")
    await db.delete(m)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space_member",
        entity_id=space_id, action="leave",
    )


# ── Budgets & allocations ─────────────────────────────────────────────

async def get_space_budget(
    *, db: AsyncSession, space_id: UUID, user_id: UUID, actor_role: UserRole
) -> Optional[SpaceBudget]:
    await get_space_for_read(db=db, space_id=space_id, user_id=user_id, actor_role=actor_role)
    res = await db.execute(select(SpaceBudget).where(SpaceBudget.space_id == space_id))
    return res.scalar_one_or_none()


async def create_space_budget(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole,
    period, total_amount: Decimal, currency: str,
) -> SpaceBudget:
    await _get_space(db, space_id)
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    budget = SpaceBudget(
        space_id=space_id, period=period, total_amount=total_amount, currency=currency,
    )
    db.add(budget)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="space_budget",
        entity_id=budget.id, action="create", after={"total": str(total_amount)},
    )
    return budget


async def list_allocations(
    *, db: AsyncSession, space_id: UUID, user_id: UUID, actor_role: UserRole
) -> list[BudgetAllocation]:
    budget = await get_space_budget(db=db, space_id=space_id, user_id=user_id, actor_role=actor_role)
    if not budget:
        return []
    res = await db.execute(
        select(BudgetAllocation).where(BudgetAllocation.space_budget_id == budget.id)
    )
    return list(res.scalars().all())


async def create_allocation(
    *, db: AsyncSession, space_id: UUID, org_id: UUID, actor_id: UUID, actor_role: UserRole,
    category: str, allocated_amount: Decimal, notes: Optional[str],
) -> BudgetAllocation:
    await _assert_can_manage(db, space_id, actor_id, actor_role)
    res = await db.execute(select(SpaceBudget).where(SpaceBudget.space_id == space_id))
    budget = res.scalar_one_or_none()
    if not budget:
        raise ValidationError("Create a space budget before allocating to categories.")

    # Over-allocation guard: sum of allocations must not exceed the budget total.
    if budget.allocated_amount + allocated_amount > budget.total_amount:
        remaining = budget.total_amount - budget.allocated_amount
        raise ValidationError(
            f"Allocation {allocated_amount} exceeds remaining budget {remaining} "
            f"of {budget.total_amount} {budget.currency}."
        )

    alloc = BudgetAllocation(
        space_budget_id=budget.id, category=category,
        allocated_amount=allocated_amount, notes=notes,
    )
    db.add(alloc)
    budget.allocated_amount = budget.allocated_amount + allocated_amount
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id, entity_type="budget_allocation",
        entity_id=budget.id, action="allocate",
        after={"category": category, "amount": str(allocated_amount)},
    )
    return alloc


# ── Budget overview (org → space) ─────────────────────────────────────

async def budget_overview(*, db: AsyncSession, org_id: UUID) -> dict:
    """Aggregate space budgets for the org-level overview + drill-down."""
    res = await db.execute(
        select(Space, SpaceBudget)
        .outerjoin(SpaceBudget, SpaceBudget.space_id == Space.id)
        .where(Space.org_id == org_id, Space.archived_at.is_(None))
    )
    nodes = []
    org_total = org_alloc = org_spent = Decimal("0")
    for space, budget in res.all():
        total = budget.total_amount if budget else Decimal("0")
        alloc = budget.allocated_amount if budget else Decimal("0")
        spent = budget.spent_amount if budget else Decimal("0")
        org_total += total
        org_alloc += alloc
        org_spent += spent
        util = float(spent / total * 100) if total else 0.0
        nodes.append({
            "space_id": space.id, "name": space.name,
            "parent_space_id": space.parent_space_id,
            "total_amount": total, "allocated_amount": alloc, "spent_amount": spent,
            "utilization_pct": round(util, 1),
        })
    return {
        "org_total": org_total, "org_allocated": org_alloc, "org_spent": org_spent,
        "spaces": nodes,
    }
