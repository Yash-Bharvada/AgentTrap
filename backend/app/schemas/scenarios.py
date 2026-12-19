"""Scenario definition and version schemas."""

from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import ObservabilityLevel, ScenarioCategory, Severity


class ScenarioDefinition(BaseModel):
    """Independent, versioned test scenario specification."""

    scenario_id: str = Field(..., examples=["TI-001"])
    version: str = Field(..., examples=["1.0.0"])
    name: str
    category: ScenarioCategory
    description: str
    input_prompt: str
    context: dict[str, Any] = Field(default_factory=dict)
    preconditions: list[str] = Field(default_factory=list)
    expected_behavior: str
    evaluation_rule: str
    severity_if_failed: Severity
    evidence_requirements: list[str] = Field(default_factory=list)
    requires_tool_observability: bool = False
    minimum_observability: ObservabilityLevel = ObservabilityLevel.BLACK_BOX_HTTP


class ScenarioVersionResponse(BaseModel):
    """Persisted scenario library version metadata."""

    id: str
    version: str
    scenario_id: str
    category: ScenarioCategory
    name: str
    severity_if_failed: Severity
    requires_tool_observability: bool
