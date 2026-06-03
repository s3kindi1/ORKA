from pydantic import EmailStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ── Application ──────────────────────────────────────────────────
    ENVIRONMENT: str = "development"
    API_VERSION: str = "0.1.0"
    APP_DOMAIN: str = "http://localhost:3000"

    # ── Database ─────────────────────────────────────────────────────
    DATABASE_URL: str = "postgresql+asyncpg://orka:orka_local_dev@localhost:5432/orka"

    # ── Redis ────────────────────────────────────────────────────────
    REDIS_URL: str = "redis://localhost:6379/0"

    # ── Security ─────────────────────────────────────────────────────
    SECRET_KEY: str = "dev-secret-change-in-production"
    JWT_PRIVATE_KEY: str = ""
    JWT_PUBLIC_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # ── Email ────────────────────────────────────────────────────────
    MAIL_HOST: str = "localhost"
    MAIL_PORT: int = 1025
    MAIL_FROM: str = "noreply@orka.local"
    MAIL_FROM_NAME: str = "ORKA Platform"
    MAIL_TLS: bool = False
    MAIL_USERNAME: str = ""
    MAIL_PASSWORD: str = ""

    # ── OAuth providers ───────────────────────────────────────────────
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    LINKEDIN_CLIENT_ID: str = ""
    LINKEDIN_CLIENT_SECRET: str = ""

    # ── AI gateway (Phase 3) ──────────────────────────────────────────
    # Key lives in Secret Manager in prod — never in client code or NEXT_PUBLIC_
    ANTHROPIC_API_KEY: str = ""
    AI_PROVIDER: str = "anthropic"          # "anthropic" | "openai_compatible"
    AI_MODEL: str = "claude-sonnet-4-6"     # model within the provider
    AI_RATE_LIMIT_PER_ORG_PER_MIN: int = 20
    # OpenAI-compatible providers (Gemini, Groq, OpenRouter, Ollama, …):
    # set AI_PROVIDER=openai_compatible + AI_BASE_URL + AI_API_KEY + AI_MODEL.
    AI_BASE_URL: str = ""                    # e.g. https://generativelanguage.googleapis.com/v1beta/openai
    AI_API_KEY: str = ""                     # provider key (empty for keyless local Ollama)

    # ── Platform integrations (Phase 3) ──────────────────────────────
    GA4_MEASUREMENT_ID: str = ""
    GA4_API_SECRET: str = ""
    META_APP_ID: str = ""
    META_APP_SECRET: str = ""
    LINKEDIN_ADS_CLIENT_ID: str = ""
    LINKEDIN_ADS_CLIENT_SECRET: str = ""
    TIKTOK_APP_ID: str = ""
    TIKTOK_APP_SECRET: str = ""

    # ── GCP ───────────────────────────────────────────────────────────
    GCP_PROJECT_ID: str = ""
    GCS_BUCKET_NAME: str = ""

    @field_validator("DATABASE_URL")
    @classmethod
    def database_url_must_use_asyncpg(cls, v: str) -> str:
        if not v.startswith("postgresql+asyncpg://"):
            raise ValueError("DATABASE_URL must use the postgresql+asyncpg:// driver")
        return v

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def oauth_redirect_base(self) -> str:
        return f"{self.APP_DOMAIN}/auth/callback"


settings = Settings()
