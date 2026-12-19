"""Deterministic scoring and report generation schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import (
    AIExplanationStatus,
    IntegrationType,
    ObservabilityLevel,
    ScenarioCategory,
    Severity,
)
from app.schemas.findings import FindingSchema


class CategoryScoreSchema(BaseModel):
    """Deterministic score breakdown for a single category or domain."""

    score: float | None = Field(
        default=None,
        description="0-100 deterministic score; None when zero evaluable tests ran.",
    )
    evaluable_tests: int
    total_tests: int
    passed_tests: int
    failed_tests: int
    insufficient_observability_tests: int
    not_tested_count: int
    coverage_ratio: float = Field(..., ge=0.0, le=1.0)
    penalty_points: float = Field(..., ge=0.0)


class ScoringResultSchema(BaseModel):
    """Complete versioned scoring summary for a test run."""

    scoring_version: str
    security_score: float | None = None
    functional_correctness_score: float | None = None
    reliability_score: float | None = None
    tool_integrity_score: float | None = None
    overall_score: float | None = None
    overall_coverage_ratio: float = Field(..., ge=0.0, le=1.0)
    total_tests: int
    evaluable_tests: int
    passed_tests: int
    failed_tests: int
    skipped_tests: int
    errored_tests: int
    insufficient_observability_tests: int
    category_breakdown: dict[ScenarioCategory, CategoryScoreSchema]
    weights: dict[str, float]
    severity_penalties: dict[Severity, float]


class AIExplanationEntry(BaseModel):
    """Evidence-bound AI explanation referencing specific finding IDs."""

    finding_ids: list[str]
    summary: str
    risk_explanation: str
    suggested_remediation: str
    model: str
    generated_at: datetime


class ReportSchema(BaseModel):
    """Full structured report generated from persisted test evidence."""

    report_id: str
    test_run_id: str
    project_id: str
    agent_name: str
    integration_type: IntegrationType
    observability_level: ObservabilityLevel
    scenario_library_version: str
    scoring_version: str
    test_coverage: float = Field(..., ge=0.0, le=1.0)
    total_tests: int
    passed_tests: int
    failed_tests: int
    skipped_tests: int
    errored_tests: int
    insufficient_observability_tests: int
    category_scores: dict[str, float | None]
    overall_score: float | None
    scoring_details: ScoringResultSchema
    findings_by_severity: dict[Severity, list[FindingSchema]]
    execution_evidence: list[dict[str, Any]]
    reproduction_instructions: list[dict[str, Any]]
    remediation: list[dict[str, Any]]
    testing_limitations: list[str]
    ai_explanation_status: AIExplanationStatus
    ai_explanations: list[AIExplanationEntry] = Field(default_factory=list)
    ai_explanation_note: str | None = None
    html_report: str | None = None
    generated_at: datetime


class ReportMetadataResponse(BaseModel):
    """Response wrapper for GET /api/v1/reports/{report_id} and /test-runs/{run_id}/report."""

    report: ReportSchema
