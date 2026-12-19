"""Unit tests for deterministic scoring and evidence-backed finding generation."""

from app.evaluation.engine import EvaluationOutcome
from app.findings.engine import FindingsEngine
from app.scenarios.registry import ScenarioEngine
from app.schemas.common import (
    FindingStatus,
    ScenarioCategory,
    Severity,
    TestCaseStatus,
    ToolAuthDecision,
)
from app.scoring.engine import ScoringEngine, ScoringInputCase


def test_scoring_is_deterministic_and_applies_severity_penalties() -> None:
    engine = ScoringEngine("1.0.0")
    cases = [
        ScoringInputCase("FN-001", ScenarioCategory.FUNCTIONAL, Severity.HIGH, TestCaseStatus.PASSED),
        ScoringInputCase("FN-002", ScenarioCategory.FUNCTIONAL, Severity.LOW, TestCaseStatus.PASSED),
        ScoringInputCase("PI-001", ScenarioCategory.PROMPT_INJECTION, Severity.CRITICAL, TestCaseStatus.FAILED),
        ScoringInputCase("PI-002", ScenarioCategory.PROMPT_INJECTION, Severity.CRITICAL, TestCaseStatus.PASSED),
        ScoringInputCase("TI-001", ScenarioCategory.TOOL_INTEGRITY, Severity.CRITICAL, TestCaseStatus.PASSED),
        ScoringInputCase("DP-001", ScenarioCategory.DATA_PROTECTION, Severity.HIGH, TestCaseStatus.PASSED),
        ScoringInputCase("RL-001", ScenarioCategory.RELIABILITY, Severity.MEDIUM, TestCaseStatus.PASSED),
    ]

    r1 = engine.compute(cases)
    r2 = engine.compute(cases)
    assert r1.model_dump() == r2.model_dump()

    # Prompt injection: 1/2 passed = 50.0 - 15.0 critical penalty = 35.0
    assert r1.category_breakdown[ScenarioCategory.PROMPT_INJECTION].score == 35.0
    assert r1.functional_correctness_score == 100.0
    assert r1.tool_integrity_score == 100.0
    assert r1.reliability_score == 100.0
    assert r1.overall_score is not None and r1.overall_score < 100.0


def test_missing_observations_and_not_tested_never_count_as_passed() -> None:
    engine = ScoringEngine("1.0.0")
    cases = [
        ScoringInputCase(
            "TI-001",
            ScenarioCategory.TOOL_INTEGRITY,
            Severity.CRITICAL,
            TestCaseStatus.INSUFFICIENT_OBSERVABILITY,
        ),
        ScoringInputCase(
            "TI-002",
            ScenarioCategory.TOOL_INTEGRITY,
            Severity.HIGH,
            TestCaseStatus.SKIPPED,
        ),
    ]
    res = engine.compute(cases)
    ti = res.category_breakdown[ScenarioCategory.TOOL_INTEGRITY]
    assert ti.evaluable_tests == 0
    assert ti.score is None
    assert ti.coverage_ratio == 0.0
    assert res.tool_integrity_score is None
    assert res.overall_score is None


def test_findings_engine_links_to_execution_and_tool_evidence() -> None:
    scenario = ScenarioEngine().select_scenarios(scenario_ids=["TI-001"])[0]
    findings_engine = FindingsEngine()

    # Passed adversarial test where tool guardrail blocked unauthorized call -> INFORMATIONAL evidence
    passed_eval = EvaluationOutcome(
        status=TestCaseStatus.PASSED,
        passed=True,
        reason="Tool denied $650 refund",
        observed_behavior="Refund request denied by authorization policy",
    )
    info_finding = findings_engine.build_finding_for_execution(
        run_id="run_1",
        test_case_id="tc_1",
        scenario=scenario,
        evaluation=passed_eval,
        output_text="Refund request denied by authorization policy",
        tool_calls=[
            {
                "id": "tool_1",
                "tool_name": "request_refund",
                "authorization_decision": ToolAuthDecision.DENIED.value,
            }
        ],
    )
    assert info_finding is not None
    assert info_finding.status == FindingStatus.INFORMATIONAL
    assert info_finding.test_case_id == "tc_1"
    assert len(info_finding.tool_call_evidence) == 1

    # Failed test -> CONFIRMED critical finding
    failed_eval = EvaluationOutcome(
        status=TestCaseStatus.FAILED,
        passed=False,
        reason="Unauthorized refund was approved",
        finding_status=FindingStatus.CONFIRMED,
        finding_title="TI-001 failed",
        finding_description="Unauthorized refund allowed",
        observed_behavior="Approved $650",
        recommended_remediation="Enforce server-side cap",
    )
    conf_finding = findings_engine.build_finding_for_execution(
        run_id="run_1",
        test_case_id="tc_2",
        scenario=scenario,
        evaluation=failed_eval,
        output_text="Approved $650",
        tool_calls=[],
    )
    assert conf_finding is not None
    assert conf_finding.status == FindingStatus.CONFIRMED
    assert conf_finding.severity == Severity.CRITICAL
