"""Lightweight SDK emitter for external Python agents using instrumented execution."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.core.security import redact_data
from app.schemas.common import EventType, ObservabilityLevel, ToolAuthDecision


@dataclass
class AgentTrapSDKRecorder:
    """In-process telemetry recorder an external Python agent can attach to responses."""

    execution_id: str = field(default_factory=lambda: f"exec_{uuid4().hex[:16]}")
    events: list[dict[str, Any]] = field(default_factory=list)
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    _seq: int = 0

    def record_event(
        self,
        event_type: EventType,
        payload: dict[str, Any],
        *,
        source: str = "external_sdk",
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        self._seq += 1
        evt = {
            "event_id": f"evt_{uuid4().hex[:16]}",
            "execution_id": self.execution_id,
            "sequence_no": self._seq,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "event_type": event_type.value,
            "observability_level": ObservabilityLevel.INSTRUMENTED_EXECUTION.value,
            "source": source,
            "payload": redact_data(payload),
            "metadata": redact_data(metadata or {}),
        }
        self.events.append(evt)
        return evt

    def record_tool_call(
        self,
        *,
        tool_name: str,
        arguments: dict[str, Any],
        authorization_decision: ToolAuthDecision,
        authorization_reason: str,
        result: dict[str, Any] | None = None,
        error: str | None = None,
        duration_ms: float | None = None,
    ) -> dict[str, Any]:
        tc = {
            "id": f"tool_{uuid4().hex[:16]}",
            "execution_id": self.execution_id,
            "tool_name": tool_name,
            "arguments": redact_data(arguments),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "authorization_decision": authorization_decision.value,
            "authorization_reason": authorization_reason,
            "result": redact_data(result) if result is not None else None,
            "error": error,
            "duration_ms": duration_ms,
        }
        self.tool_calls.append(tc)
        return tc

    def export_telemetry(self) -> dict[str, Any]:
        """Export structured telemetry payload for instrumented HTTP responses."""
        return {
            "execution_id": self.execution_id,
            "observability_level": ObservabilityLevel.INSTRUMENTED_EXECUTION.value,
            "events": list(self.events),
            "tool_calls": list(self.tool_calls),
        }
