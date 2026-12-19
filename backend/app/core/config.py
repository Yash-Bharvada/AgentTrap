"""Application configuration via environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the AgentTrap backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AgentTrap"
    app_env: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # API / CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Database
    database_url: str = "sqlite:///./agenttrap.db"

    # Security & SSRF Controls
    allow_http_localhost: bool = False
    allowed_target_hosts: str = ""  # Comma-separated allowlisted hostnames/domains
    require_https_external: bool = False
    http_adapter_timeout_seconds: float = Field(default=10.0, ge=0.5, le=60.0)
    http_adapter_max_response_bytes: int = Field(default=1_048_576, ge=1024, le=10_485_760)
    http_adapter_max_redirects: int = Field(default=0, ge=0, le=3)
    rate_limit_requests_per_minute: int = Field(default=60, ge=1, le=6000)

    # Execution Engine
    execution_mode: Literal["local_queue", "inline"] = "local_queue"
    execution_max_workers: int = Field(default=2, ge=1, le=8)

    # Optional external LLM provider for the reference agent
    llm_provider: Literal["none", "openai_compatible"] = "none"
    llm_api_key: str = ""
    llm_model: str = ""
    llm_base_url: str = ""
    llm_timeout_seconds: float = Field(default=15.0, ge=1.0, le=60.0)

    # Optional Cloudflare integration (never required for standalone execution)
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    cloudflare_workers_ai_model: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    cloudflare_service_secret: str = ""
    cloudflare_d1_bridge_url: str = ""

    @property
    def allowlisted_hosts(self) -> list[str]:
        """Parse comma-separated allowed target hosts into normalized lowercase entries."""
        if not self.allowed_target_hosts.strip():
            return []
        return [
            h.strip().lower()
            for h in self.allowed_target_hosts.split(",")
            if h.strip()
        ]

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        if not self.cors_origins.strip():
            return []
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
