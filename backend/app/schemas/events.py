"""Standardized execution event and tool-call evidence schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import EventType, ObservabilityLevel, ToolAuthDecision


class ToolCallRecordSchema(BaseModel):
    """Recorded tool call with explicit authorization decision."""

    id: str
    execution_id: str
    run_id: str
    test_case_id: str
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime
    authorization_decision: ToolAuthDecision
    authorization_reason: str
    result: dict[str, Any] | None = None
    error: str | None = None
    duration_ms: float | None = None


class ExecutionEventSchema(BaseModel):
    """Standard event schema emitted by adapters and instrumentation."""

    event_id: str
    run_id: str
    test_case_id: str
    execution_id: str
    sequence_no: int
    timestamp: datetime
    event_type: EventType
    observability_level: ObservabilityLevel
    source: str
    payload: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)


class TestRunEventsResponse(BaseModel):
    """Response payload for GET /api/v1/test-runs/{run_id}/events."""

    run_id: str
    observability_level: ObservabilityLevel
    events: list[ExecutionEventSchema]
    tool_calls: list[ToolCallRecordSchema]
    total_events: int
    total_tool_calls: int
