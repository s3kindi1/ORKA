"""Unit tests for influencer service — tier auto-assignment, status guards."""

from decimal import Decimal

import pytest

from src.services.influencer import _auto_tier
from src.models.influencer import InfluencerTier


class TestAutoTier:
    def test_nano_below_10k(self):
        assert _auto_tier(0) == InfluencerTier.nano
        assert _auto_tier(9_999) == InfluencerTier.nano

    def test_micro_10k_to_99k(self):
        assert _auto_tier(10_000) == InfluencerTier.micro
        assert _auto_tier(99_999) == InfluencerTier.micro

    def test_macro_100k_to_999k(self):
        assert _auto_tier(100_000) == InfluencerTier.macro
        assert _auto_tier(999_999) == InfluencerTier.macro

    def test_mega_1m_and_above(self):
        assert _auto_tier(1_000_000) == InfluencerTier.mega
        assert _auto_tier(50_000_000) == InfluencerTier.mega


class TestBlocklistGuard:
    @pytest.mark.asyncio
    async def test_blocked_influencer_cannot_be_assigned(self):
        from unittest.mock import AsyncMock, MagicMock
        from uuid import uuid4
        from src.core.exceptions import ForbiddenError
        from src.models.influencer import Influencer, InfluencerStatus, InfluencerTier, InfluencerPlatform
        from src.services.influencer import assign_to_campaign

        mock_db = AsyncMock()
        blocked = MagicMock(spec=Influencer)
        blocked.id = uuid4()
        blocked.status = InfluencerStatus.blocked

        with pytest.raises(ForbiddenError, match="[Bb]locked"):
            from unittest.mock import patch
            with patch("src.services.influencer.get_influencer", new_callable=AsyncMock, return_value=blocked):
                await assign_to_campaign(
                    db=mock_db,
                    campaign_id=uuid4(),
                    influencer_id=blocked.id,
                    org_id=uuid4(),
                    actor_id=uuid4(),
                )

    @pytest.mark.asyncio
    async def test_blocked_influencer_cannot_be_approved(self):
        from unittest.mock import AsyncMock, MagicMock, patch
        from uuid import uuid4
        from src.core.exceptions import ConflictError
        from src.models.influencer import Influencer, InfluencerStatus
        from src.services.influencer import approve_influencer

        mock_db = AsyncMock()
        blocked = MagicMock(spec=Influencer)
        blocked.id = uuid4()
        blocked.status = InfluencerStatus.blocked

        with patch("src.services.influencer.get_influencer", new_callable=AsyncMock, return_value=blocked):
            with pytest.raises(ConflictError):
                await approve_influencer(
                    db=mock_db, influencer_id=blocked.id, org_id=uuid4(), actor_id=uuid4()
                )
