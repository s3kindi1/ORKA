"""Shared team campaign calendar events (Outlook-style booking)."""

import enum
from datetime import date as date_type
from typing import Optional
from uuid import UUID

from sqlalchemy import Boolean, Date, Enum as SAEnum, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class CalendarEventType(str, enum.Enum):
    campaign = "campaign"
    launch = "launch"
    meeting = "meeting"
    deadline = "deadline"
    review = "review"
    other = "other"


class CalendarEvent(Base, UUIDPrimaryKey, TimestampMixin):
    """An org-shared calendar slot — visible to all team members in the org."""

    __tablename__ = "calendar_events"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    event_type: Mapped[CalendarEventType] = mapped_column(
        SAEnum(CalendarEventType, name="calendar_event_type", native_enum=True),
        nullable=False,
        default=CalendarEventType.campaign,
    )
    start_date: Mapped[date_type] = mapped_column(Date, nullable=False, index=True)
    # Inclusive end date; equals start_date for single-day slots.
    end_date: Mapped[date_type] = mapped_column(Date, nullable=False)
    all_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Optional link to a campaign this slot relates to.
    campaign_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("campaigns.id", ondelete="SET NULL"),
        nullable=True,
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    color: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    created_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<CalendarEvent id={self.id} {self.title!r} {self.start_date}>"
