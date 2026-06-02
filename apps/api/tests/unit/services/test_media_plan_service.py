"""Unit tests for media plan service — budget guard, date validation, tier logic."""

from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from src.services.media_plan import add_channel, add_flight, create_plan
from src.models.media_plan import (
    MediaChannel, MediaFlight, MediaPlan, MediaPlanChannel,
    MediaPlanObjective, MediaPlanStatus,
)
from src.core.exceptions import ConflictError, ValidationError


class TestMediaPlanDateValidation:
    @pytest.mark.asyncio
    async def test_end_date_before_start_raises(self):
        db = AsyncMock()
        db.flush = AsyncMock()

        with patch("src.services.media_plan.write_audit_log", new_callable=AsyncMock):
            with pytest.raises(ValidationError, match="end_date"):
                await create_plan(
                    db=db, org_id=uuid4(), actor_id=uuid4(),
                    title="Bad Plan",
                    objective=MediaPlanObjective.awareness,
                    total_budget=Decimal("1000"),
                    start_date=date.today() + timedelta(days=5),
                    end_date=date.today(),
                )

    @pytest.mark.asyncio
    async def test_valid_dates_pass(self):
        db = AsyncMock()
        db.add = MagicMock()
        db.flush = AsyncMock()

        today = date.today()
        mock_plan = MagicMock(spec=MediaPlan)
        mock_plan.id = uuid4()

        def _add_side_effect(obj):
            if isinstance(obj, MediaPlan):
                obj.id = uuid4()

        db.add.side_effect = _add_side_effect

        with patch("src.services.media_plan.write_audit_log", new_callable=AsyncMock):
            result = await create_plan(
                db=db, org_id=uuid4(), actor_id=uuid4(),
                title="Good Plan",
                objective=MediaPlanObjective.awareness,
                total_budget=Decimal("5000"),
                start_date=today,
                end_date=today + timedelta(days=30),
            )
        assert result is not None


class TestChannelBudgetGuard:
    @pytest.mark.asyncio
    async def test_over_allocation_raises_conflict(self):
        db = AsyncMock()

        plan = MagicMock(spec=MediaPlan)
        plan.id = uuid4()
        plan.total_budget = Decimal("1000")
        plan.currency = "OMR"
        plan.channels = []
        plan.allocated_budget = Decimal("0")   # property must be set explicitly on mock

        with patch("src.services.media_plan.get_plan", new_callable=AsyncMock, return_value=plan):
            with pytest.raises(ConflictError, match="exceed"):
                await add_channel(
                    db=db, plan_id=plan.id, org_id=uuid4(), actor_id=uuid4(),
                    channel=MediaChannel.meta,
                    allocated_budget=Decimal("1500"),  # > total_budget
                )

    @pytest.mark.asyncio
    async def test_valid_allocation_passes(self):
        db = AsyncMock()
        db.add = MagicMock()
        db.flush = AsyncMock()

        plan = MagicMock(spec=MediaPlan)
        plan.id = uuid4()
        plan.total_budget = Decimal("1000")
        plan.currency = "OMR"
        plan.channels = []
        plan.allocated_budget = Decimal("0")

        def _add_side_effect(obj):
            if isinstance(obj, MediaPlanChannel):
                obj.id = uuid4()

        db.add.side_effect = _add_side_effect

        with patch("src.services.media_plan.get_plan", new_callable=AsyncMock, return_value=plan):
            with patch("src.services.media_plan.write_audit_log", new_callable=AsyncMock):
                result = await add_channel(
                    db=db, plan_id=plan.id, org_id=uuid4(), actor_id=uuid4(),
                    channel=MediaChannel.meta,
                    allocated_budget=Decimal("400"),
                )
        assert result is not None


class TestFlightDateGuard:
    @pytest.mark.asyncio
    async def test_flight_outside_plan_dates_raises(self):
        db = AsyncMock()
        ch_result = AsyncMock()

        today = date.today()
        plan = MagicMock(spec=MediaPlan)
        plan.start_date = today
        plan.end_date = today + timedelta(days=30)

        ch = MagicMock(spec=MediaPlanChannel)
        ch.id = uuid4()
        ch.plan = plan

        mock_execute = AsyncMock()
        mock_execute.scalar_one_or_none = MagicMock(return_value=ch)
        db.execute = AsyncMock(return_value=mock_execute)

        with pytest.raises(ValidationError, match="dates"):
            await add_flight(
                db=db, channel_id=ch.id, org_id=uuid4(), actor_id=uuid4(),
                title="Out-of-range flight",
                start_date=today - timedelta(days=5),  # before plan start
                end_date=today + timedelta(days=10),
                budget=Decimal("200"),
            )
