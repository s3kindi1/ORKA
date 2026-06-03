"""AI provider-abstraction gateway.

Rules (§M-AI):
- Provider key NEVER reaches the browser; held server-side only.
- Every response is labelled "AI-generated" with a confidence indicator.
- Per-org rate limit: 20 req/min (enforced via Redis).
- Prompts must not leak PII or secrets.
- Graceful fallback if the provider is unavailable.
- All requests are offloaded to Celery for anything > ~200ms.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from enum import Enum
from typing import Any, Optional
from uuid import UUID

import redis.asyncio as aioredis  # type: ignore[import-untyped]
import structlog

from src.config import settings
from src.core.exceptions import RateLimitError

logger = structlog.get_logger()

_REDIS_KEY_PREFIX = "ai_rate:"
_WINDOW_SECONDS = 60


class AITaskType(str, Enum):
    campaign_summary = "campaign_summary"
    recommendations = "recommendations"
    report_writer = "report_writer"
    chat = "chat"
    forecast = "forecast"
    trend_detection = "trend_detection"


@dataclass
class AIResponse:
    content: str
    task_type: AITaskType
    model: str
    confidence: float         # 0.0 – 1.0
    is_ai_generated: bool = True
    provider: str = "anthropic"
    input_tokens: int = 0
    output_tokens: int = 0


async def check_rate_limit(org_id: UUID) -> None:
    """Raise RateLimitError if the org has exceeded 20 AI calls/min."""
    key = f"{_REDIS_KEY_PREFIX}{org_id}"
    r = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
    try:
        pipe = r.pipeline()
        await pipe.incr(key)
        await pipe.expire(key, _WINDOW_SECONDS)
        results = await pipe.execute()
        count = results[0]
        if count > settings.AI_RATE_LIMIT_PER_ORG_PER_MIN:
            raise RateLimitError(
                f"AI rate limit exceeded ({settings.AI_RATE_LIMIT_PER_ORG_PER_MIN} req/min per org)."
            )
    finally:
        await r.aclose()


async def call_ai(
    *,
    org_id: UUID,
    task_type: AITaskType,
    system_prompt: str,
    user_message: str,
    max_tokens: int = 1024,
) -> AIResponse:
    """Single entry-point for all AI calls. Never called directly from route handlers —
    always via a service function that provides the structured prompt.
    """
    await check_rate_limit(org_id)

    if settings.AI_PROVIDER == "anthropic":
        return await _call_anthropic(
            task_type=task_type,
            system_prompt=system_prompt,
            user_message=user_message,
            max_tokens=max_tokens,
        )

    if settings.AI_PROVIDER == "openai_compatible":
        return await _call_openai_compatible(
            task_type=task_type,
            system_prompt=system_prompt,
            user_message=user_message,
            max_tokens=max_tokens,
        )

    raise NotImplementedError(f"AI provider '{settings.AI_PROVIDER}' not supported.")


async def _call_anthropic(
    *,
    task_type: AITaskType,
    system_prompt: str,
    user_message: str,
    max_tokens: int,
) -> AIResponse:
    if not settings.ANTHROPIC_API_KEY:
        raise RuntimeError("ANTHROPIC_API_KEY is not configured.")

    import anthropic  # type: ignore[import-untyped]

    client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
    try:
        message = await client.messages.create(
            model=settings.AI_MODEL,
            max_tokens=max_tokens,
            system=system_prompt,
            messages=[{"role": "user", "content": user_message}],
        )
        content = message.content[0].text if message.content else ""
        return AIResponse(
            content=content,
            task_type=task_type,
            model=settings.AI_MODEL,
            confidence=0.85,          # default confidence for direct LLM responses
            provider="anthropic",
            input_tokens=message.usage.input_tokens,
            output_tokens=message.usage.output_tokens,
        )
    except Exception as exc:
        logger.error("ai_gateway.call_failed", provider="anthropic", error=str(exc))
        # Graceful degradation — return a placeholder rather than crashing
        return AIResponse(
            content="AI insight temporarily unavailable. Please try again.",
            task_type=task_type,
            model=settings.AI_MODEL,
            confidence=0.0,
            provider="anthropic",
        )


async def _call_openai_compatible(
    *,
    task_type: AITaskType,
    system_prompt: str,
    user_message: str,
    max_tokens: int,
) -> AIResponse:
    """Call any OpenAI-compatible chat-completions endpoint (Gemini, Groq,
    OpenRouter, Ollama, …). Configured via AI_BASE_URL / AI_API_KEY / AI_MODEL.
    The key stays server-side; never returned to the client."""
    import httpx

    if not settings.AI_BASE_URL:
        raise RuntimeError("AI_BASE_URL is not configured for the openai_compatible provider.")

    headers = {"Content-Type": "application/json"}
    if settings.AI_API_KEY:  # local Ollama needs no key
        headers["Authorization"] = f"Bearer {settings.AI_API_KEY}"

    payload = {
        "model": settings.AI_MODEL,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
    }
    url = f"{settings.AI_BASE_URL.rstrip('/')}/chat/completions"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        content = data["choices"][0]["message"]["content"]
        usage = data.get("usage", {})
        return AIResponse(
            content=content,
            task_type=task_type,
            model=settings.AI_MODEL,
            confidence=0.85,
            provider="openai_compatible",
            input_tokens=usage.get("prompt_tokens", 0),
            output_tokens=usage.get("completion_tokens", 0),
        )
    except Exception as exc:
        logger.error("ai_gateway.call_failed", provider="openai_compatible", error=str(exc))
        return AIResponse(
            content="AI insight temporarily unavailable. Please try again.",
            task_type=task_type,
            model=settings.AI_MODEL,
            confidence=0.0,
            provider="openai_compatible",
        )


# ── High-level AI functions ───────────────────────────────────────────

async def generate_campaign_summary(
    org_id: UUID, campaign_name: str, campaign_data: dict
) -> AIResponse:
    system = (
        "You are a marketing analyst assistant for ORKA, a GCC marketing intelligence platform. "
        "Provide concise, actionable campaign summaries. "
        "Never include PII, credentials, or internal system details in your response."
    )
    user = (
        f"Generate a professional 3-paragraph summary for the campaign '{campaign_name}'. "
        f"Campaign data: {_sanitise(campaign_data)}"
    )
    return await call_ai(
        org_id=org_id,
        task_type=AITaskType.campaign_summary,
        system_prompt=system,
        user_message=user,
        max_tokens=512,
    )


async def generate_recommendations(
    org_id: UUID, context: dict
) -> AIResponse:
    system = (
        "You are a marketing strategy advisor for GCC brands. "
        "Provide 3–5 specific, actionable recommendations based on the provided data. "
        "Format each recommendation as: [Priority: High/Medium/Low] Recommendation text."
    )
    user = f"Based on the following campaign performance data, provide recommendations: {_sanitise(context)}"
    return await call_ai(
        org_id=org_id,
        task_type=AITaskType.recommendations,
        system_prompt=system,
        user_message=user,
        max_tokens=768,
    )


def _sanitise(data: dict) -> dict:
    """Remove any keys that could contain PII or secrets before passing to the AI."""
    _BLOCKED = {"email", "password", "token", "secret", "api_key", "phone", "national_id"}
    return {k: v for k, v in data.items() if k.lower() not in _BLOCKED}
