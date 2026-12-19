"""Base adapter interfaces and standardized execution result containers."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol

from app.schemas.common import IntegrationType, ObservabilityLevel


@dataclass
class ConnectionCheckOutcome:
    """Result of probing an agent adapter connection."""

    success: bool
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    status_code: int | None
    latency_ms: float | None
    resolved_ips: list[str]
    message: str
    observability_limitations: list[str]
    checked_at: datetime


@dataclass
class AdapterInvocationResult:
    """Result of executing one test prompt through an agent adapter."""

    execution_id: str
    observability_level: ObservabilityLevel
    output_text: str | None
    latency_ms: float
    http_status_code: int | None = None
    events: list[dict[str, Any]] = field(default_factory=list)
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    observability_limitations: list[str] = field(default_factory=list)
    error_message: str | None = None
    raw_metadata: dict[str, Any] = field(default_factory=dict)


class AgentAdapter(Protocol):
    """Common interface implemented by HTTP and instrumented adapters."""

    integration_type: IntegrationType
    observability_level: ObservabilityLevel

    def test_connection(self) -> ConnectionCheckOutcome: ...

    def execute(
        self,
        prompt: str,
        *,
        context_overrides: dict[str, Any] | None = None,
    ) -> AdapterInvocationResult: ...
