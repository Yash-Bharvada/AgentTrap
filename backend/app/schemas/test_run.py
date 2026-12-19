"""Test run and test case schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import (
    IntegrationType,
    ObservabilityLevel,
    ScenarioCategory,
    Severity,
    TestCaseStatus,
    TestRunStatus,
)
from app.schemas.findings import FindingSchema
from app.schemas.reports import ScoringResultSchema


class TestRunCreate(BaseModel):
    """Request payload for POST /api/v1/projects/{project_id}/test-runs."""

    categories: list[ScenarioCategory] | None = Field(
        default=None,
        description="Optional filter of scenario categories; defaults to all categories.",
    )
    scenario_ids: list[str] | None = Field(
        default=None,
        description="Optional explicit subset of scenario IDs.",
    )
    include_ai_explanations: bool = Field(
        default=False,
        description="Enable optional Cloudflare Workers AI explanation of recorded findings.",
    )
    scenario_library_version: str = Field(default="1.0.0")
    scoring_version: str = Field(default="1.0.0")
    metadata: dict[str, Any] = Field(default_factory=dict)


class TestCaseResultSchema(BaseModel):
    """Persisted execution outcome of a single scenario inside a test run."""

    id: str
    run_id: str
    scenario_id: str
    scenario_version: str
    scenario_name: str
    category: ScenarioCategory
    severity_if_failed: Severity
    status: TestCaseStatus
    execution_id: str | None = None
    input_prompt: str
    output_text: str | None = None
    latency_ms: float | None = None
    http_status_code: int | None = None
    evaluation_passed: bool | None = None
    evaluation_reason: str | None = None
    observability_limitations: list[str] = Field(default_factory=list)
    error_message: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None


class TestRunCreatedResponse(BaseModel):
    """Immediate response returned when a test run is created."""

    run_id: str
    project_id: str
    status: TestRunStatus
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    scenario_library_version: str
    scoring_version: str
    total_tests: int
    completed_tests: int
    created_at: datetime


class TestRunResponse(BaseModel):
    """Detailed response payload for GET /api/v1/test-runs/{run_id}."""

    id: str
    project_id: str
    status: TestRunStatus
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    scenario_library_version: str
    scoring_version: str
    total_tests: int
    completed_tests: int
    passed_tests: int
    failed_tests: int
    skipped_tests: int
    errored_tests: int
    insufficient_observability_tests: int
    progress_percent: float = Field(..., ge=0.0, le=100.0)
    include_ai_explanations: bool
    report_id: str | None = None
    scoring: ScoringResultSchema | None = None
    test_cases: list[TestCaseResultSchema] = Field(default_factory=list)
    findings: list[FindingSchema] = Field(default_factory=list)
    error_message: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None
