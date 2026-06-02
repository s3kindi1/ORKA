"""Custom Dashboard models (§M4)."""

import enum
from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import Boolean, Enum as SAEnum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class DashboardVisibility(str, enum.Enum):
    private = "private"
    team = "team"
    org = "org"
    template = "template"


class DashboardWidgetType(str, enum.Enum):
    kpi_card = "kpi_card"
    line_chart = "line_chart"
    bar_chart = "bar_chart"
    pie_chart = "pie_chart"
    table = "table"
    map = "map"
    text = "text"
    image = "image"


class Dashboard(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "dashboards"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    owner_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    visibility: Mapped[DashboardVisibility] = mapped_column(
        SAEnum(DashboardVisibility, name="dashboard_visibility", native_enum=True),
        nullable=False, default=DashboardVisibility.private,
    )
    team_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("teams.id", ondelete="SET NULL"), nullable=True,
    )
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # 0 = manual refresh; seconds otherwise
    refresh_interval: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    layout: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    widgets: Mapped[list["DashboardWidget"]] = relationship(
        "DashboardWidget", back_populates="dashboard", cascade="all, delete-orphan",
        primaryjoin="and_(DashboardWidget.dashboard_id == Dashboard.id, DashboardWidget.is_deleted == False)",
    )


class DashboardWidget(Base, UUIDPrimaryKey):
    __tablename__ = "dashboard_widgets"

    from datetime import datetime
    from sqlalchemy import DateTime, func
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False,
    )

    dashboard_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("dashboards.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    widget_type: Mapped[DashboardWidgetType] = mapped_column(
        SAEnum(DashboardWidgetType, name="dashboard_widget_type", native_enum=True),
        nullable=False,
    )
    title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # {x, y, w, h} — 12-col grid
    position: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # Source, filters, metrics, date range, thresholds — JSON-Schema validated on write
    config: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    dashboard: Mapped["Dashboard"] = relationship("Dashboard", back_populates="widgets")
