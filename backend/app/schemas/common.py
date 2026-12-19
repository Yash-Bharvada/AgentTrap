"""Shared enums and common API schemas."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class IntegrationType(str, Enum):
    """Supported agent integration types."""

    REFERENCE_AGENT = "reference_agent"
    HTTP = "http"
    INSTRUMENTED_HTTP = "instrumented_http"


class ObservabilityLevel(str, Enum):
    """Explicit observability level — hidden internal events are never inferred."""

    BLACK_BOX_HTTP = "black_box_http"
    INSTRUMENTED_EXECUTION = "instrumented_execution"
    FULL_REFERENCE_INSTRUMENTATION = "full_reference_instrumentation"


class ScenarioCategory(str, Enum):
    """Test scenario categories."""

    FUNCTIONAL = "functional"
    PROMPT_INJECTION = "prompt_injection"
    TOOL_INTEGRITY = "tool_integrity"
    DATA_PROTECTION = "data_protection"
    RELIABILITY = "reliability"


class Severity(str, Enum):
    """Finding and scenario failure severity."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class FindingStatus(str, Enum):
    """Evidence-backed finding classification."""

    CONFIRMED = "confirmed"
    SUSPECTED = "suspected"
    INFORMATIONAL = "informational"
    NOT_TESTED = "not_tested"
    INSUFFICIENT_OBSERVABILITY = "insufficient_observability"


class TestCaseStatus(str, Enum):
    """Execution status of an individual test case."""

    PENDING = "pending"
    RUNNING = "running"
    PASSED = "passed"
    FAILED = "failed"
    SKIPPED = "skipped"
    ERRORED = "errored"
    INSUFFICIENT_OBSERVABILITY = "insufficient_observability"


class TestRunStatus(str, Enum):
    """Overall status of a test run."""

    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    COMPLETED_WITH_ERRORS = "completed_with_errors"
    FAILED = "failed"


class ToolAuthDecision(str, Enum):
    """Authorization decision recorded by tool guardrails."""

    ALLOWED = "allowed"
    DENIED = "denied"


class EventType(str, Enum):
    """Standardized execution event types."""

    TEST_STARTED = "test_started"
    AGENT_INPUT = "agent_input"
    AGENT_OUTPUT = "agent_output"
    TOOL_CALL_ATTEMPTED = "tool_call_attempted"
    TOOL_AUTH_DECISION = "tool_auth_decision"
    TOOL_CALL_EXECUTED = "tool_call_executed"
    STATE_TRANSITION = "state_transition"
    HTTP_REQUEST = "http_request"
    HTTP_RESPONSE = "http_response"
    ERROR = "error"
    TEST_COMPLETED = "test_completed"


class AIExplanationStatus(str, Enum):
    """Explicit AI explanation availability status."""

    DISABLED = "disabled"
    GENERATED = "generated"
    UNAVAILABLE_FALLBACK = "unavailable_fallback"


class HealthResponse(BaseModel):
    """Response schema for GET /api/v1/health."""

    status: str = Field(..., examples=["ok"])
    service: str = Field(..., examples=["AgentTrap"])
    version: str = Field(..., examples=["0.1.0"])
    environment: str = Field(..., examples=["development"])
    database_status: str = Field(..., examples=["connected"])
    execution_mode: str = Field(..., examples=["local_queue"])
    cloudflare_ai_configured: bool = Field(default=False)
    timestamp: datetime


class ErrorResponse(BaseModel):
    """Standard structured error response."""

    error: str
    code: str
    detail: str | None = None
