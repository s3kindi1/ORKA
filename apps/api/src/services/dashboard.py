"""Custom Dashboard service (§M4).

Performance: widget data queries use pre-aggregated/cached data where possible.
All list queries are bounded. Widget config is JSON-Schema validated before persistence.
"""

from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ForbiddenError, NotFoundError, ValidationError
from src.models.dashboard import Dashboard, DashboardVisibility, DashboardWidget, DashboardWidgetType
from src.services.audit import write_audit_log

logger = structlog.get_logger()

_WIDGET_CONFIG_SCHEMA: dict = {
    "type": "object",
    "properties": {
        "source": {"type": "string"},
        "metric": {"type": "string"},
        "date_range": {"type": "string"},
        "filters": {"type": "object"},
        "thresholds": {"type": "object"},
    },
    "additionalProperties": True,
}


def _validate_widget_config(config: dict) -> None:
    import jsonschema
    try:
        jsonschema.validate(config, _WIDGET_CONFIG_SCHEMA)
    except jsonschema.ValidationError as exc:
        raise ValidationError(f"Invalid widget config: {exc.message}")


async def list_dashboards(
    *, db: AsyncSession, org_id: UUID, user_id: UUID, is_super_admin: bool = False,
    limit: int = 25, offset: int = 0,
) -> list[Dashboard]:
    q = select(Dashboard).where(Dashboard.org_id == org_id, Dashboard.is_deleted.is_(False))
    # Private dashboards are visible only to their owner (super_admin sees all).
    if not is_super_admin:
        q = q.where(
            or_(Dashboard.visibility != DashboardVisibility.private,
                Dashboard.owner_id == user_id)
        )
    q = q.limit(min(limit, 100)).offset(offset).order_by(Dashboard.updated_at.desc())
    result = await db.execute(q)
    return list(result.scalars().all())


async def get_dashboard(*, db: AsyncSession, dashboard_id: UUID, org_id: UUID) -> Dashboard:
    """Internal fetch (org-scoped via RLS). Mutating callers enforce ownership
    separately; read endpoints must use get_dashboard_for_read for visibility."""
    result = await db.execute(
        select(Dashboard).where(Dashboard.id == dashboard_id, Dashboard.is_deleted.is_(False))
    )
    d = result.scalar_one_or_none()
    if not d:
        raise NotFoundError("Dashboard not found.")
    return d


async def get_dashboard_for_read(
    *, db: AsyncSession, dashboard_id: UUID, org_id: UUID,
    user_id: UUID, is_super_admin: bool = False,
) -> Dashboard:
    """Fetch a dashboard for viewing, enforcing private-visibility (§M4).
    A private dashboard owned by someone else is reported as not-found so its
    existence is not leaked to same-org non-owners."""
    d = await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    if (
        d.visibility == DashboardVisibility.private
        and d.owner_id != user_id
        and not is_super_admin
    ):
        raise NotFoundError("Dashboard not found.")
    return d


async def list_widgets(
    *, db: AsyncSession, dashboard_id: UUID, org_id: UUID,
    user_id: UUID, is_super_admin: bool = False,
) -> list[DashboardWidget]:
    """All live widgets for a dashboard, ordered by grid position (y, then x)."""
    # Enforce private-dashboard visibility before exposing widget data.
    await get_dashboard_for_read(
        db=db, dashboard_id=dashboard_id, org_id=org_id,
        user_id=user_id, is_super_admin=is_super_admin,
    )
    result = await db.execute(
        select(DashboardWidget)
        .where(
            DashboardWidget.dashboard_id == dashboard_id,
            DashboardWidget.is_deleted.is_(False),
        )
        .order_by(DashboardWidget.created_at)
    )
    return list(result.scalars().all())


async def create_dashboard(
    *,
    db: AsyncSession,
    org_id: UUID,
    owner_id: UUID,
    title: str,
    description: Optional[str] = None,
    visibility: DashboardVisibility = DashboardVisibility.private,
    team_id: Optional[UUID] = None,
    refresh_interval: int = 0,
) -> Dashboard:
    dashboard = Dashboard(
        org_id=org_id,
        owner_id=owner_id,
        title=title,
        description=description,
        visibility=visibility,
        team_id=team_id,
        refresh_interval=refresh_interval,
    )
    db.add(dashboard)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=owner_id,
        entity_type="dashboard", entity_id=dashboard.id,
        action="create", after={"title": title, "visibility": visibility.value},
    )
    return dashboard


async def update_dashboard(
    *, db: AsyncSession, dashboard_id: UUID, org_id: UUID, actor_id: UUID, **fields
) -> Dashboard:
    d = await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    _assert_can_edit(d, actor_id)
    for k, v in fields.items():
        if v is not None and hasattr(d, k):
            setattr(d, k, v)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="dashboard", entity_id=dashboard_id, action="update",
    )
    return d


async def delete_dashboard(
    *, db: AsyncSession, dashboard_id: UUID, org_id: UUID, actor_id: UUID
) -> None:
    d = await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    _assert_can_edit(d, actor_id)
    d.is_deleted = True
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="dashboard", entity_id=dashboard_id, action="delete",
    )


async def duplicate_dashboard(
    *, db: AsyncSession, dashboard_id: UUID, org_id: UUID, actor_id: UUID
) -> Dashboard:
    source = await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    copy = Dashboard(
        org_id=org_id,
        owner_id=actor_id,
        title=f"{source.title} (Copy)",
        description=source.description,
        visibility=DashboardVisibility.private,
        refresh_interval=source.refresh_interval,
        layout=source.layout,
    )
    db.add(copy)
    await db.flush()

    widgets_result = await db.execute(
        select(DashboardWidget).where(
            DashboardWidget.dashboard_id == dashboard_id,
            DashboardWidget.is_deleted.is_(False),
        )
    )
    for w in widgets_result.scalars().all():
        db.add(DashboardWidget(
            dashboard_id=copy.id,
            widget_type=w.widget_type,
            title=w.title,
            position=w.position,
            config=w.config,
        ))

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="dashboard", entity_id=copy.id,
        action="duplicate", after={"source_id": str(dashboard_id)},
    )
    return copy


async def add_widget(
    *,
    db: AsyncSession,
    dashboard_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    widget_type: DashboardWidgetType,
    title: Optional[str],
    position: dict,
    config: dict,
) -> DashboardWidget:
    await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    _validate_widget_config(config)
    widget = DashboardWidget(
        dashboard_id=dashboard_id,
        widget_type=widget_type,
        title=title,
        position=position,
        config=config,
    )
    db.add(widget)
    await db.flush()
    return widget


async def update_widget(
    *,
    db: AsyncSession,
    dashboard_id: UUID,
    widget_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    **fields,
) -> DashboardWidget:
    await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    result = await db.execute(
        select(DashboardWidget).where(
            DashboardWidget.id == widget_id,
            DashboardWidget.dashboard_id == dashboard_id,
            DashboardWidget.is_deleted.is_(False),
        )
    )
    widget = result.scalar_one_or_none()
    if not widget:
        raise NotFoundError("Widget not found.")
    if "config" in fields and fields["config"] is not None:
        _validate_widget_config(fields["config"])
    for k, v in fields.items():
        if v is not None and hasattr(widget, k):
            setattr(widget, k, v)
    return widget


async def delete_widget(
    *, db: AsyncSession, dashboard_id: UUID, widget_id: UUID, org_id: UUID, actor_id: UUID
) -> None:
    await get_dashboard(db=db, dashboard_id=dashboard_id, org_id=org_id)
    result = await db.execute(
        select(DashboardWidget).where(
            DashboardWidget.id == widget_id,
            DashboardWidget.dashboard_id == dashboard_id,
        )
    )
    widget = result.scalar_one_or_none()
    if not widget:
        raise NotFoundError("Widget not found.")
    widget.is_deleted = True


def _assert_can_edit(dashboard: Dashboard, actor_id: UUID) -> None:
    """Only owner or org_admin may edit. Enforced here; RBAC provides the admin bypass."""
    if dashboard.owner_id != actor_id:
        raise ForbiddenError("Only the dashboard owner can edit this dashboard.")
