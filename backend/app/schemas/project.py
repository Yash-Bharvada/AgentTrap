"""Project management and connection test schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, model_validator

from app.schemas.common import IntegrationType, ObservabilityLevel


class ProjectCreate(BaseModel):
    """Request payload for POST /api/v1/projects."""

    name: str = Field(..., min_length=2, max_length=120, examples=["Customer Support Reference Agent"])
    description: str = Field(
        default="",
        max_length=1000,
        examples=["Synthetic customer support agent with explicit refund authorization"],
    )
    integration_type: IntegrationType = Field(
        default=IntegrationType.REFERENCE_AGENT,
        examples=["reference_agent"],
    )
    target_url: str | None = Field(
        default=None,
        max_length=2048,
        examples=["https://agent.example.com/invoke"],
    )
    endpoint_authorized: bool = Field(
        default=False,
        description="Explicit authorization confirmation required for external HTTP endpoints.",
    )
    authorization_note: str | None = Field(
        default=None,
        max_length=500,
        description="Audit note documenting who authorized testing of the external endpoint.",
    )
    auth_headers: dict[str, str] = Field(
        default_factory=dict,
        description="Optional outbound headers (redacted in logs, events, and responses).",
    )
    request_timeout_seconds: float | None = Field(default=None, ge=0.5, le=60.0)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_integration_requirements(self) -> "ProjectCreate":
        if self.integration_type in (IntegrationType.HTTP, IntegrationType.INSTRUMENTED_HTTP):
            if not self.target_url:
                raise ValueError("target_url is required for HTTP and instrumented_http projects")
            if not self.endpoint_authorized:
                raise ValueError(
                    "endpoint_authorized must be True to register an external HTTP endpoint"
                )
        return self


class ProjectRunSummary(BaseModel):
    """Compact test-run summary embedded in project dashboard responses."""

    id: str
    project_id: str
    project_name: str | None = None
    status: str
    score: float | None = None
    finding_count: int = 0
    started_at: datetime
    completed_at: datetime | None = None
    total_scenarios: int = 0
    completed_scenarios: int = 0
    passed_scenarios: int = 0
    failed_scenarios: int = 0
    report_id: str | None = None
    severity_counts: dict[str, int] = Field(default_factory=dict)


class ProjectResponse(BaseModel):
    """Response payload representing a registered AgentTrap project."""

    id: str = Field(..., examples=["proj_01JABC123456"])
    name: str
    description: str
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    target_url: str | None = None
    endpoint_url: str | None = None
    endpoint_authorized: bool
    authorization_note: str | None = None
    has_auth_headers: bool = False
    request_timeout_seconds: float | None = None
    status: str = "active"
    framework: str | None = None
    total_runs: int = 0
    scenarios_executed: int = 0
    last_run: ProjectRunSummary | None = None
    recent_runs: list[ProjectRunSummary] = Field(default_factory=list)
    score_history: list[dict[str, Any]] = Field(default_factory=list)
    finding_history: list[dict[str, Any]] = Field(default_factory=list)
    observability_limitations: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime


class ProjectListResponse(BaseModel):
    """Response payload for GET /api/v1/projects."""

    projects: list[ProjectResponse]
    total: int


class ConnectionTestResponse(BaseModel):
    """Response payload for POST /api/v1/projects/{project_id}/test-connection."""

    project_id: str
    success: bool
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    status_code: int | None = None
    latency_ms: float | None = None
    resolved_ips: list[str] = Field(default_factory=list)
    message: str
    observability_limitations: list[str] = Field(default_factory=list)
    checked_at: datetime
