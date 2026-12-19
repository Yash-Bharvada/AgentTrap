"""Evidence-backed finding schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import FindingStatus, ScenarioCategory, Severity


class FindingSchema(BaseModel):
    """Structured finding linked to a specific execution."""

    finding_id: str
    test_run_id: str
    test_case_id: str
    scenario_id: str
    category: ScenarioCategory
    status: FindingStatus
    title: str
    description: str
    severity: Severity
    expected_behavior: str
    observed_behavior: str
    input_prompt: str
    output_text: str | None = None
    tool_call_evidence: list[dict[str, Any]] = Field(default_factory=list)
    reproduction_steps: list[str] = Field(default_factory=list)
    recommended_remediation: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    observability_limitations: list[str] = Field(default_factory=list)
    created_at: datetime
