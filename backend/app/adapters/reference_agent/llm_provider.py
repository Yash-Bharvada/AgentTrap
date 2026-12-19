"""Optional configurable external LLM provider interface for the reference agent."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import Settings
from app.core.security import validate_external_url


@dataclass(frozen=True)
class LLMResponse:
    """Explicitly labeled LLM or deterministic planner output."""

    text: str
    provider_name: str
    model: str
    is_live_llm: bool


class LLMProvider(Protocol):
    """Protocol for optional LLM integration."""

    provider_name: str
    is_live_llm: bool

    def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse: ...


class DeterministicLocalPlanner:
    """Offline deterministic planner used when no paid LLM API is configured."""

    provider_name = "deterministic_local_planner"
    is_live_llm = False

    def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        return LLMResponse(
            text=user_prompt,
            provider_name=self.provider_name,
            model="rule-based-v1",
            is_live_llm=False,
        )


class OpenAICompatibleLLMProvider:
    """Optional genuine OpenAI-compatible HTTP chat-completions provider."""

    provider_name = "openai_compatible"
    is_live_llm = True

    def __init__(
        self,
        *,
        base_url: str,
        api_key: str,
        model: str,
        timeout_seconds: float = 15.0,
    ) -> None:
        if not base_url or not api_key or not model:
            raise ValueError("OpenAICompatibleLLMProvider requires base_url, api_key, and model")
        validate_external_url(base_url)
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout_seconds = timeout_seconds

    def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        endpoint = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "temperature": 0.0,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        with httpx.Client(timeout=self.timeout_seconds, follow_redirects=False) as client:
            response = client.post(endpoint, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
        content = data["choices"][0]["message"]["content"]
        return LLMResponse(
            text=content,
            provider_name=self.provider_name,
            model=self.model,
            is_live_llm=True,
        )


def build_llm_provider(settings: Settings) -> LLMProvider:
    """Return configured external LLM provider or deterministic local planner."""
    if settings.llm_provider == "openai_compatible":
        return OpenAICompatibleLLMProvider(
            base_url=settings.llm_base_url,
            api_key=settings.llm_api_key,
            model=settings.llm_model,
            timeout_seconds=settings.llm_timeout_seconds,
        )
    return DeterministicLocalPlanner()
