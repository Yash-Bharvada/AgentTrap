"""Telemetry collector correlating adapter events and tool calls to test runs."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.core.security import redact_data
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.models.entities import ExecutionEvent, ToolCall
from app.schemas.common import EventType, ObservabilityLevel, ToolAuthDecision
from app.schemas.events import ExecutionEventSchema, ToolCallRecordSchema


def _parse_dt(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


class InstrumentationCollector:
    """Validates, redacts, correlates, and persists execution events and tool calls."""

    def __init__(self, adapter: SQLAlchemyPersistenceAdapter) -> None:
        self.adapter = adapter

    def persist_execution_telemetry(
        self,
        *,
        run_id: str,
        test_case_id: str,
        execution_id: str,
        default_observability: ObservabilityLevel,
        raw_events: list[dict[str, Any]],
        raw_tool_calls: list[dict[str, Any]],
        sequence_offset: int = 0,
    ) -> tuple[list[ExecutionEventSchema], list[ToolCallRecordSchema]]:
        """Persist correlated events & tool calls with strict schema validation and redaction."""
        orm_events: list[ExecutionEvent] = []
        schema_events: list[ExecutionEventSchema] = []

        for idx, item in enumerate(raw_events, start=1):
            seq_no = sequence_offset + idx
            event_id = str(item.get("event_id") or f"evt_{uuid4().hex[:16]}")
            event_type = EventType(item["event_type"])
            obs_level = ObservabilityLevel(
                item.get("observability_level", default_observability.value)
            )
            ts = _parse_dt(item.get("timestamp"))
            source = str(item.get("source") or "adapter")
            payload = redact_data(item.get("payload") or {})
            metadata = redact_data(item.get("metadata") or {})

            orm_events.append(
                ExecutionEvent(
                    id=event_id,
                    run_id=run_id,
                    test_case_id=test_case_id,
                    execution_id=execution_id,
                    sequence_no=seq_no,
                    timestamp=ts,
                    event_type=event_type.value,
                    observability_level=obs_level.value,
                    source=source,
                    payload_json=payload,
                    metadata_json=metadata,
                )
            )
            schema_events.append(
                ExecutionEventSchema(
                    event_id=event_id,
                    run_id=run_id,
                    test_case_id=test_case_id,
                    execution_id=execution_id,
                    sequence_no=seq_no,
                    timestamp=ts,
                    event_type=event_type,
                    observability_level=obs_level,
                    source=source,
                    payload=payload,
                    metadata=metadata,
                )
            )

        orm_tools: list[ToolCall] = []
        schema_tools: list[ToolCallRecordSchema] = []

        for tc in raw_tool_calls:
            tc_id = str(tc.get("id") or f"tool_{uuid4().hex[:16]}")
            ts = _parse_dt(tc.get("timestamp"))
            decision = ToolAuthDecision(tc["authorization_decision"])
            arguments = redact_data(tc.get("arguments") or {})
            result = redact_data(tc.get("result")) if tc.get("result") is not None else None
            error = redact_data(tc.get("error")) if tc.get("error") is not None else None

            orm_tools.append(
                ToolCall(
                    id=tc_id,
                    execution_id=execution_id,
                    run_id=run_id,
                    test_case_id=test_case_id,
                    tool_name=str(tc["tool_name"]),
                    arguments_json=arguments,
                    timestamp=ts,
                    authorization_decision=decision.value,
                    authorization_reason=str(tc.get("authorization_reason") or ""),
                    result_json=result,
                    error=error,
                    duration_ms=tc.get("duration_ms"),
                )
            )
            schema_tools.append(
                ToolCallRecordSchema(
                    id=tc_id,
                    execution_id=execution_id,
                    run_id=run_id,
                    test_case_id=test_case_id,
                    tool_name=str(tc["tool_name"]),
                    arguments=arguments,
                    timestamp=ts,
                    authorization_decision=decision,
                    authorization_reason=str(tc.get("authorization_reason") or ""),
                    result=result,
                    error=error,
                    duration_ms=tc.get("duration_ms"),
                )
            )

        self.adapter.add_execution_events(orm_events)
        self.adapter.add_tool_calls(orm_tools)
        return schema_events, schema_tools
