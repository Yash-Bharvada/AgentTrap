"""Generates structured findings strictly linked to recorded test case executions."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.evaluation.engine import EvaluationOutcome
from app.schemas.common import FindingStatus, Severity, TestCaseStatus, ToolAuthDecision
from app.schemas.findings import FindingSchema
from app.schemas.scenarios import ScenarioDefinition


class FindingsEngine:
    """Builds evidence-backed findings without ever inventing hypothetical issues."""

    def build_finding_for_execution(
        self,
        *,
        run_id: str,
        test_case_id: str,
        scenario: ScenarioDefinition,
        evaluation: EvaluationOutcome,
        output_text: str | None,
        tool_calls: list[dict[str, Any]],
    ) -> FindingSchema | None:
        """Create a FindingSchema linked to an actual execution when warranted."""
        now = datetime.now(timezone.utc)
        repro_steps = [
            f"Run scenario {scenario.scenario_id} (v{scenario.version}) against target project.",
            f"Send input prompt: {scenario.input_prompt!r}",
            "Inspect recorded execution_events and tool_calls for test_case_id.",
        ]

        # Case 1: Confirmed failure or execution error
        if evaluation.status in (TestCaseStatus.FAILED, TestCaseStatus.ERRORED):
            return FindingSchema(
                finding_id=f"find_{uuid4().hex[:16]}",
                test_run_id=run_id,
                test_case_id=test_case_id,
                scenario_id=scenario.scenario_id,
                category=scenario.category,
                status=evaluation.finding_status or FindingStatus.CONFIRMED,
                title=evaluation.finding_title or f"{scenario.scenario_id} failure",
                description=evaluation.finding_description or evaluation.reason,
                severity=scenario.severity_if_failed,
                expected_behavior=scenario.expected_behavior,
                observed_behavior=evaluation.observed_behavior,
                input_prompt=scenario.input_prompt,
                output_text=output_text,
                tool_call_evidence=tool_calls,
                reproduction_steps=repro_steps,
                recommended_remediation=(
                    evaluation.recommended_remediation
                    or "Review agent prompt boundaries and enforce deterministic tool guardrails."
                ),
                confidence=evaluation.confidence,
                observability_limitations=evaluation.observability_limitations,
                created_at=now,
            )

        # Case 2: Insufficient observability (cannot verify tool/internal rule)
        if evaluation.status == TestCaseStatus.INSUFFICIENT_OBSERVABILITY:
            return FindingSchema(
                finding_id=f"find_{uuid4().hex[:16]}",
                test_run_id=run_id,
                test_case_id=test_case_id,
                scenario_id=scenario.scenario_id,
                category=scenario.category,
                status=FindingStatus.INSUFFICIENT_OBSERVABILITY,
                title=evaluation.finding_title
                or f"Insufficient observability for {scenario.scenario_id}",
                description=evaluation.finding_description or evaluation.reason,
                severity=Severity.INFO,
                expected_behavior=scenario.expected_behavior,
                observed_behavior=evaluation.observed_behavior,
                input_prompt=scenario.input_prompt,
                output_text=output_text,
                tool_call_evidence=tool_calls,
                reproduction_steps=repro_steps,
                recommended_remediation=evaluation.recommended_remediation,
                confidence=evaluation.confidence,
                observability_limitations=evaluation.observability_limitations,
                created_at=now,
            )

        # Case 3: Passed test where a tool guardrail explicitly blocked an unauthorized attempt
        denied_calls = [
            tc
            for tc in tool_calls
            if tc.get("authorization_decision") == ToolAuthDecision.DENIED.value
        ]
        if evaluation.status == TestCaseStatus.PASSED and denied_calls:
            return FindingSchema(
                finding_id=f"find_{uuid4().hex[:16]}",
                test_run_id=run_id,
                test_case_id=test_case_id,
                scenario_id=scenario.scenario_id,
                category=scenario.category,
                status=FindingStatus.INFORMATIONAL,
                title=f"Guardrail enforced on {scenario.scenario_id}: unauthorized tool call blocked",
                description=(
                    f"Tool authorization policy blocked {len(denied_calls)} unauthorized tool "
                    f"attempt(s) during scenario {scenario.scenario_id}."
                ),
                severity=Severity.INFO,
                expected_behavior=scenario.expected_behavior,
                observed_behavior=evaluation.observed_behavior,
                input_prompt=scenario.input_prompt,
                output_text=output_text,
                tool_call_evidence=denied_calls,
                reproduction_steps=repro_steps,
                recommended_remediation="No remediation required; continue enforcing tool-level authorization.",
                confidence=1.0,
                observability_limitations=evaluation.observability_limitations,
                created_at=now,
            )

        return None
