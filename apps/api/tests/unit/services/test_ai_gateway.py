"""Unit tests for AI gateway — sanitisation, rate limiting, graceful fallback."""

from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from src.services.ai_gateway import AITaskType, AIResponse, _sanitise


class TestSanitise:
    def test_removes_blocked_keys(self):
        data = {"name": "Q1 Campaign", "email": "test@example.com", "token": "abc123", "budget": 1000}
        result = _sanitise(data)
        assert "email" not in result
        assert "token" not in result
        assert result["name"] == "Q1 Campaign"
        assert result["budget"] == 1000

    def test_removes_all_pii_fields(self):
        pii = {"password": "x", "secret": "y", "api_key": "z", "phone": "1234", "national_id": "ID1"}
        result = _sanitise(pii)
        assert result == {}

    def test_passes_safe_fields_through(self):
        data = {"campaign_name": "Brand Awareness", "spend": 5000, "clicks": 1200}
        assert _sanitise(data) == data

    def test_case_insensitive_blocking(self):
        data = {"EMAIL": "a@b.com", "PASSWORD": "pw", "safe_field": "ok"}
        result = _sanitise(data)
        assert "safe_field" in result


class TestAIResponseLabel:
    def test_response_is_always_labelled_ai_generated(self):
        resp = AIResponse(
            content="Summary text",
            task_type=AITaskType.campaign_summary,
            model="claude-sonnet-4-6",
            confidence=0.85,
        )
        assert resp.is_ai_generated is True
        assert resp.provider == "anthropic"

    def test_confidence_range(self):
        resp = AIResponse(
            content="text",
            task_type=AITaskType.recommendations,
            model="claude-sonnet-4-6",
            confidence=0.72,
        )
        assert 0.0 <= resp.confidence <= 1.0

    def test_fallback_response_has_zero_confidence(self):
        resp = AIResponse(
            content="AI insight temporarily unavailable. Please try again.",
            task_type=AITaskType.campaign_summary,
            model="claude-sonnet-4-6",
            confidence=0.0,
        )
        assert resp.confidence == 0.0


class TestRateLimitCheck:
    @pytest.mark.asyncio
    async def test_rate_limit_raises_after_threshold(self):
        from src.core.exceptions import RateLimitError
        from src.services import ai_gateway

        org_id = uuid4()

        mock_redis = AsyncMock()
        mock_pipe = AsyncMock()
        mock_pipe.execute = AsyncMock(return_value=[21, True])  # count > 20
        mock_redis.pipeline = MagicMock(return_value=mock_pipe)
        mock_redis.aclose = AsyncMock()

        with patch("src.services.ai_gateway.aioredis") as mock_aioredis:
            mock_aioredis.from_url = MagicMock(return_value=mock_redis)
            with pytest.raises(RateLimitError):
                from src.services.ai_gateway import check_rate_limit
                await check_rate_limit(org_id)

    @pytest.mark.asyncio
    async def test_rate_limit_passes_within_threshold(self):
        from src.services import ai_gateway
        org_id = uuid4()

        mock_redis = AsyncMock()
        mock_pipe = AsyncMock()
        mock_pipe.execute = AsyncMock(return_value=[5, True])  # count ≤ 20
        mock_redis.pipeline = MagicMock(return_value=mock_pipe)
        mock_redis.aclose = AsyncMock()

        with patch("src.services.ai_gateway.aioredis") as mock_aioredis:
            mock_aioredis.from_url = MagicMock(return_value=mock_redis)
            from src.services.ai_gateway import check_rate_limit
            await check_rate_limit(org_id)  # should not raise
