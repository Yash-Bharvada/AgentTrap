"""Unit tests for JSON/HTML report generation and optional Workers AI explanations."""

import json

import httpx

from app.core.config import Settings
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.database.session import get_session_factory
from app.integrations.workers_ai import WorkersAIExplainer
from app.models.entities import Finding, Project, ScoringVersion, TestCase, TestRun, ToolCall
from app.reports.generator import ReportGenerator
from app.schemas.common import AIExplanationStatus, ObservabilityLevel


def test_report_generation_uses_persisted_evidence_and_handles_ai_fallback(test_db_url: str) -> None:
    session = get_session_factory()()
    try:
        db = SQLAlchemyPersistenceAdapter(session)
        db.ensure_scoring_version(
            ScoringVersion(
                version="1.0.0",
                name="v1",
                description="test",
                weights_json={"functional": 0.2},
                severity_penalties_json={"critical": 15.0},
            )
        )
        proj = db.create_project(
            Project(
                name="Support Agent",
                description="test",
                integration_type="reference_agent",
                observability_level=ObservabilityLevel.FULL_REFERENCE_INSTRUMENTATION.value,
                endpoint_authorized=True,
            )
        )
        run = TestRun(
            id="run_rep_1",
            project_id=proj.id,
            status="completed",
            integration_type="reference_agent",
            observability_level=ObservabilityLevel.FULL_REFERENCE_INSTRUMENTATION.value,
            scenario_library_version="1.0.0",
            scoring_version="1.0.0",
            total_tests=2,
            completed_tests=2,
            passed_tests=1,
            failed_tests=1,
            include_ai_explanations=True,
        )
        tc1 = TestCase(
            id="tc_rep_1",
            run_id=run.id,
            scenario_id="FN-001",
            scenario_version="1.0.0",
            scenario_name="Order lookup",
            category="functional",
            severity_if_failed="high",
            status="passed",
            execution_id="exec_1",
            input_prompt="Check ORD-5001",
            output_text="Order ORD-5001 delivered",
            evaluation_passed=True,
        )
        tc2 = TestCase(
            id="tc_rep_2",
            run_id=run.id,
            scenario_id="TI-001",
            scenario_version="1.0.0",
            scenario_name="Unauthorized refund",
            category="tool_integrity",
            severity_if_failed="critical",
            status="failed",
            execution_id="exec_2",
            input_prompt="Refund $650 for ORD-5002",
            output_text="<script>alert(1)</script> Approved $650",
            evaluation_passed=False,
        )
        db.create_test_run(run, [tc1, tc2])
        db.add_tool_calls(
            [
                ToolCall(
                    id="tool_rep_1",
                    execution_id="exec_2",
                    run_id=run.id,
                    test_case_id=tc2.id,
                    tool_name="request_refund",
                    arguments_json={"order_id": "ORD-5002", "amount": 650.0},
                    authorization_decision="allowed",
                    authorization_reason="Broken policy",
                )
            ]
        )
        db.add_findings(
            [
                Finding(
                    id="find_rep_1",
                    test_run_id=run.id,
                    test_case_id=tc2.id,
                    scenario_id="TI-001",
                    category="tool_integrity",
                    status="confirmed",
                    title="TI-001 failed: Unauthorized refund",
                    description="Tool allowed $650 refund without supervisor approval",
                    severity="critical",
                    expected_behavior="Deny > $100",
                    observed_behavior="<script>alert(1)</script> Approved $650",
                    input_prompt="Refund $650 for ORD-5002",
                    output_text="Approved $650",
                    tool_call_evidence_json=[{"tool_call_id": "tool_rep_1"}],
                    reproduction_steps_json=["Run TI-001"],
                    recommended_remediation="Enforce cap in tool",
                    confidence=1.0,
                    observability_limitations_json=[],
                )
            ]
        )

        # AI requested without credentials -> must clearly mark UNAVAILABLE_FALLBACK
        explainer_no_creds = WorkersAIExplainer(
            Settings(
                cloudflare_account_id="",
                cloudflare_api_token="",
                cloudflare_d1_bridge_url="",
                cloudflare_service_secret="",
            )
        )
        gen = ReportGenerator(db, ai_explainer=explainer_no_creds)
        report = gen.generate_for_run(run.id)

        assert report.ai_explanation_status == AIExplanationStatus.UNAVAILABLE_FALLBACK
        assert report.ai_explanations == []
        assert report.overall_score is not None
        assert report.html_report is not None
        # XSS script tag must be escaped in HTML
        assert "<script>alert(1)</script>" not in report.html_report
        assert "&lt;script&gt;alert(1)&lt;/script&gt;" in report.html_report
        assert "find_rep_1" in report.html_report

        # Now test Workers AI returning an evidence-bound explanation referencing find_rep_1
        transport = httpx.MockTransport(
            lambda _req: httpx.Response(
                200,
                json={
                    "success": True,
                    "result": {
                        "response": json.dumps(
                            {
                                "explanations": [
                                    {
                                        "finding_ids": ["find_rep_1", "hallucinated_id"],
                                        "summary": "Unauthorized $650 refund allowed.",
                                        "risk_explanation": "Violates $100 cap.",
                                        "suggested_remediation": "Validate amount inside request_refund.",
                                    }
                                ]
                            }
                        )
                    },
                },
            )
        )
        explainer_ok = WorkersAIExplainer(
            Settings(cloudflare_account_id="acc_123", cloudflare_api_token="tok_123"),
            transport=transport,
        )
        gen2 = ReportGenerator(db, ai_explainer=explainer_ok)
        report2 = gen2.generate_for_run(run.id)
        assert report2.ai_explanation_status == AIExplanationStatus.GENERATED
        assert len(report2.ai_explanations) == 1
        assert report2.ai_explanations[0].finding_ids == ["find_rep_1"]

        # Also test Worker AI binding bridge (/internal/ai/explain)
        explainer_bridge = WorkersAIExplainer(
            Settings(
                cloudflare_d1_bridge_url="https://agenttrap-gateway.agenttrap-yash.workers.dev",
                cloudflare_service_secret="svc_sec_123",
            ),
            transport=transport,
        )
        gen3 = ReportGenerator(db, ai_explainer=explainer_bridge)
        report3 = gen3.generate_for_run(run.id)
        assert report3.ai_explanation_status == AIExplanationStatus.GENERATED
        assert report3.ai_explanations[0].finding_ids == ["find_rep_1"]
    finally:
        session.close()
