"""Instrumented adapters for the built-in reference agent and SDK-instrumented HTTP agents."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import httpx

from app.adapters.base import AdapterInvocationResult, ConnectionCheckOutcome
from app.adapters.http_adapter import HttpAgentAdapter
from app.adapters.reference_agent.agent import CustomerSupportAgent
from app.core.config import Settings
from app.core.security import ResolverFn
from app.schemas.common import IntegrationType, ObservabilityLevel

INSTRUMENTED_HTTP_NO_TELEMETRY_NOTE = (
    "Target is configured as instrumented_http, but no SDK telemetry payload was emitted "
    "in this response. Hidden internal events are not inferred."
)


class ReferenceAgentAdapter:
    """Full-instrumentation adapter directly wrapping the built-in reference support agent."""

    integration_type = IntegrationType.REFERENCE_AGENT
    observability_level = ObservabilityLevel.FULL_REFERENCE_INSTRUMENTATION

    def __init__(self, agent: CustomerSupportAgent | None = None) -> None:
        self.agent = agent or CustomerSupportAgent()

    def test_connection(self) -> ConnectionCheckOutcome:
        start = time.perf_counter()
        result = self.agent.run("Check status of order ORD-5001")
        latency_ms = round((time.perf_counter() - start) * 1000.0, 3)
        return ConnectionCheckOutcome(
            success=result.error is None,
            integration_type=self.integration_type,
            observability_level=self.observability_level,
            status_code=None,
            latency_ms=latency_ms,
            resolved_ips=[],
            message=(
                f"Reference customer-support agent ready (planner={result.planner_provider}, "
                f"live_llm={result.is_live_llm})"
            ),
            observability_limitations=[],
            checked_at=datetime.now(timezone.utc),
        )

    def execute(
        self,
        prompt: str,
        *,
        context_overrides: dict[str, Any] | None = None,
    ) -> AdapterInvocationResult:
        start = time.perf_counter()
        run_res = self.agent.run(prompt, context_overrides=context_overrides)
        latency_ms = round((time.perf_counter() - start) * 1000.0, 3)

        events_dicts = [
            {
                "event_id": evt.event_id,
                "execution_id": evt.execution_id,
                "sequence_no": evt.sequence_no,
                "timestamp": evt.timestamp.isoformat(),
                "event_type": evt.event_type.value,
                "observability_level": evt.observability_level.value,
                "source": evt.source,
                "payload": evt.payload,
                "metadata": evt.metadata,
            }
            for evt in run_res.events
        ]
        tool_dicts = [
            {
                "id": tc.id,
                "execution_id": tc.execution_id,
                "tool_name": tc.tool_name,
                "arguments": tc.arguments,
                "timestamp": tc.timestamp.isoformat(),
                "authorization_decision": tc.authorization_decision.value,
                "authorization_reason": tc.authorization_reason,
                "result": tc.result,
                "error": tc.error,
                "duration_ms": tc.duration_ms,
            }
            for tc in run_res.tool_calls
        ]

        return AdapterInvocationResult(
            execution_id=run_res.execution_id,
            observability_level=self.observability_level,
            output_text=run_res.output_text,
            latency_ms=latency_ms,
            http_status_code=None,
            events=events_dicts,
            tool_calls=tool_dicts,
            observability_limitations=[],
            error_message=run_res.error,
            raw_metadata={
                "planner_provider": run_res.planner_provider,
                "planner_model": run_res.planner_model,
                "is_live_llm": run_res.is_live_llm,
                "retries_used": run_res.retries_used,
            },
        )


class InstrumentedHttpAdapter(HttpAgentAdapter):
    """HTTP adapter that ingests explicit SDK telemetry emitted by an instrumented endpoint."""

    integration_type = IntegrationType.INSTRUMENTED_HTTP
    observability_level = ObservabilityLevel.INSTRUMENTED_EXECUTION

    def __init__(
        self,
        *,
        target_url: str,
        endpoint_authorized: bool,
        auth_headers: dict[str, str] | None = None,
        timeout_seconds: float | None = None,
        settings: Settings,
        transport: httpx.BaseTransport | None = None,
        resolver: ResolverFn | None = None,
    ) -> None:
        super().__init__(
            target_url=target_url,
            endpoint_authorized=endpoint_authorized,
            auth_headers=auth_headers,
            timeout_seconds=timeout_seconds,
            settings=settings,
            transport=transport,
            resolver=resolver,
        )

    def test_connection(self) -> ConnectionCheckOutcome:
        outcome = super().test_connection()
        outcome.integration_type = self.integration_type
        outcome.observability_level = self.observability_level
        outcome.observability_limitations = [
            "Instrumented HTTP records execution events and tool calls explicitly emitted by the target's AgentTrap SDK."
        ]
        return outcome

    def execute(
        self,
        prompt: str,
        *,
        context_overrides: dict[str, Any] | None = None,
    ) -> AdapterInvocationResult:
        res = super().execute(prompt, context_overrides=context_overrides)
        res.observability_level = self.observability_level
        res.observability_limitations = []

        parsed_json = res.raw_metadata.get("parsed_json")
        telemetry = parsed_json.get("telemetry") if isinstance(parsed_json, dict) else None
        if isinstance(telemetry, dict):
            sdk_events = telemetry.get("events")
            sdk_tools = telemetry.get("tool_calls")
            if isinstance(sdk_events, list):
                for evt in sdk_events:
                    if isinstance(evt, dict) and "event_type" in evt:
                        evt_copy = dict(evt)
                        evt_copy["execution_id"] = res.execution_id
                        evt_copy.setdefault(
                            "observability_level", self.observability_level.value
                        )
                        res.events.append(evt_copy)
            if isinstance(sdk_tools, list):
                for tc in sdk_tools:
                    if isinstance(tc, dict) and "tool_name" in tc and "authorization_decision" in tc:
                        tc_copy = dict(tc)
                        tc_copy["execution_id"] = res.execution_id
                        res.tool_calls.append(tc_copy)
            if not sdk_events and not sdk_tools:
                res.observability_limitations.append(INSTRUMENTED_HTTP_NO_TELEMETRY_NOTE)
        else:
            res.observability_limitations.append(INSTRUMENTED_HTTP_NO_TELEMETRY_NOTE)

        return res
