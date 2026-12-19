"""Generates structured JSON and auto-escaped HTML reports from stored evidence."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from jinja2 import Environment, select_autoescape

from app.core.exceptions import NotFoundError
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.integrations.cloudflare_d1 import CloudflareD1SyncBridge
from app.integrations.workers_ai import WorkersAIExplainer
from app.models.entities import Report
from app.scenarios.registry import ScenarioEngine
from app.schemas.common import (
    FindingStatus,
    IntegrationType,
    ObservabilityLevel,
    ScenarioCategory,
    Severity,
    TestCaseStatus,
)
from app.schemas.findings import FindingSchema
from app.schemas.reports import ReportSchema
from app.scoring.engine import ScoringEngine, ScoringInputCase

_HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AgentTrap Evaluation Report — {{ report.report_id }}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 2rem auto; max-width: 1080px; color: #111827; line-height: 1.5; }
    h1, h2, h3 { color: #0f172a; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem; background: #f8fafc; padding: 1rem; border: 1px solid #e2e8f0; border-radius: 8px; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
    th, td { text-align: left; padding: 0.5rem 0.75rem; border-bottom: 1px solid #e2e8f0; font-size: 0.92rem; }
    th { background: #f1f5f9; }
    .badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
    .sev-critical { background: #fee2e2; color: #991b1b; }
    .sev-high { background: #ffedd5; color: #9a3412; }
    .sev-medium { background: #fef3c7; color: #92400e; }
    .sev-low { background: #e0f2fe; color: #075985; }
    .sev-info { background: #e2e8f0; color: #334155; }
    pre { background: #0f172a; color: #f8fafc; padding: 0.75rem; border-radius: 6px; overflow-x: auto; font-size: 0.84rem; }
  </style>
</head>
<body>
  <h1>AgentTrap Security &amp; Evaluation Report</h1>
  <div class="meta-grid">
    <div><strong>Report ID:</strong> {{ report.report_id }}</div>
    <div><strong>Test Run ID:</strong> {{ report.test_run_id }}</div>
    <div><strong>Agent:</strong> {{ report.agent_name }} ({{ report.project_id }})</div>
    <div><strong>Integration:</strong> {{ report.integration_type.value }}</div>
    <div><strong>Observability:</strong> {{ report.observability_level.value }}</div>
    <div><strong>Scenario Version:</strong> {{ report.scenario_library_version }}</div>
    <div><strong>Scoring Version:</strong> {{ report.scoring_version }}</div>
    <div><strong>Overall Score:</strong> {{ report.overall_score if report.overall_score is not none else "N/A" }}</div>
    <div><strong>Coverage:</strong> {{ "%.1f"|format(report.test_coverage * 100) }}% ({{ report.passed_tests }}/{{ report.total_tests }} passed)</div>
    <div><strong>AI Explanations:</strong> {{ report.ai_explanation_status.value }}</div>
  </div>

  <h2>Category &amp; Domain Scores</h2>
  <table>
    <thead>
      <tr>
        <th>Metric / Category</th>
        <th>Score</th>
        <th>Passed</th>
        <th>Failed</th>
        <th>Insufficient Observability</th>
        <th>Not Tested</th>
        <th>Coverage</th>
      </tr>
    </thead>
    <tbody>
      {% for cat, breakdown in report.scoring_details.category_breakdown.items() %}
      <tr>
        <td>{{ cat.value }}</td>
        <td>{{ breakdown.score if breakdown.score is not none else "N/A" }}</td>
        <td>{{ breakdown.passed_tests }}</td>
        <td>{{ breakdown.failed_tests }}</td>
        <td>{{ breakdown.insufficient_observability_tests }}</td>
        <td>{{ breakdown.not_tested_count }}</td>
        <td>{{ "%.1f"|format(breakdown.coverage_ratio * 100) }}%</td>
      </tr>
      {% endfor %}
    </tbody>
  </table>

  <h2>Findings by Severity</h2>
  {% for sev, items in report.findings_by_severity.items() %}
    {% if items %}
      <h3>{{ sev.value|upper }} ({{ items|length }})</h3>
      {% for f in items %}
      <div class="card">
        <span class="badge sev-{{ sev.value }}">{{ sev.value }}</span>
        <strong>{{ f.title }}</strong> (<code>{{ f.finding_id }}</code> | status={{ f.status.value }} | scenario={{ f.scenario_id }})
        <p>{{ f.description }}</p>
        <p><strong>Expected:</strong> {{ f.expected_behavior }}</p>
        <p><strong>Observed:</strong> {{ f.observed_behavior }}</p>
        <p><strong>Remediation:</strong> {{ f.recommended_remediation }}</p>
      </div>
      {% endfor %}
    {% endif %}
  {% endfor %}

  <h2>Testing Limitations</h2>
  <ul>
    {% for lim in report.testing_limitations %}
      <li>{{ lim }}</li>
    {% else %}
      <li>None recorded for full reference instrumentation.</li>
    {% endfor %}
  </ul>

  <h2>AI Explanation Status</h2>
  <p>{{ report.ai_explanation_note }}</p>
  {% for exp in report.ai_explanations %}
    <div class="card">
      <p><strong>Referenced Findings:</strong> {{ exp.finding_ids|join(", ") }} (model: {{ exp.model }})</p>
      <p>{{ exp.summary }}</p>
      <p><strong>Risk:</strong> {{ exp.risk_explanation }}</p>
      <p><strong>Suggested Fix:</strong> {{ exp.suggested_remediation }}</p>
    </div>
  {% endfor %}
</body>
</html>
"""


class ReportGenerator:
    """Builds and persists JSON + HTML reports strictly from stored run evidence."""

    def __init__(
        self,
        adapter: SQLAlchemyPersistenceAdapter,
        ai_explainer: WorkersAIExplainer | None = None,
    ) -> None:
        self.adapter = adapter
        self.ai_explainer = ai_explainer or WorkersAIExplainer()
        self.jinja_env = Environment(autoescape=select_autoescape(["html", "xml"]))

    def generate_for_run(self, run_id: str) -> ReportSchema:
        run = self.adapter.get_test_run(run_id)
        if run is None:
            raise NotFoundError(f"Test run '{run_id}' not found", code="test_run_not_found")

        project = self.adapter.get_project(run.project_id)
        if project is None:
            raise NotFoundError(f"Project '{run.project_id}' not found", code="project_not_found")

        # Build deterministic scoring from persisted test_cases
        scoring_engine = ScoringEngine(run.scoring_version)
        scenario_engine = ScenarioEngine()
        library = scenario_engine.get_library(run.scenario_library_version)
        expected_counts: dict[ScenarioCategory, int] = {cat: 0 for cat in ScenarioCategory}
        for s in library:
            if run.selected_categories_json and s.category.value not in run.selected_categories_json:
                continue
            if run.selected_scenario_ids_json and s.scenario_id not in run.selected_scenario_ids_json:
                continue
            expected_counts[s.category] += 1

        scoring_inputs = [
            ScoringInputCase(
                scenario_id=tc.scenario_id,
                category=ScenarioCategory(tc.category),
                severity_if_failed=Severity(tc.severity_if_failed),
                status=TestCaseStatus(tc.status),
            )
            for tc in run.test_cases
        ]
        scoring_result = scoring_engine.compute(
            scoring_inputs, expected_counts_by_category=expected_counts
        )

        # Load persisted findings
        orm_findings = self.adapter.list_findings_for_run(run_id)
        findings: list[FindingSchema] = [
            FindingSchema(
                finding_id=f.id,
                test_run_id=f.test_run_id,
                test_case_id=f.test_case_id,
                scenario_id=f.scenario_id,
                category=ScenarioCategory(f.category),
                status=FindingStatus(f.status),
                title=f.title,
                description=f.description,
                severity=Severity(f.severity),
                expected_behavior=f.expected_behavior,
                observed_behavior=f.observed_behavior,
                input_prompt=f.input_prompt,
                output_text=f.output_text,
                tool_call_evidence=f.tool_call_evidence_json or [],
                reproduction_steps=f.reproduction_steps_json or [],
                recommended_remediation=f.recommended_remediation,
                confidence=f.confidence,
                observability_limitations=f.observability_limitations_json or [],
                created_at=f.created_at,
            )
            for f in orm_findings
        ]

        findings_by_sev: dict[Severity, list[FindingSchema]] = {sev: [] for sev in Severity}
        for f in findings:
            findings_by_sev[f.severity].append(f)

        # Evidence, reproduction, remediation, limitations strictly from stored records
        tool_calls = self.adapter.list_tool_calls_for_run(run_id)
        tool_calls_by_tc: dict[str, list[dict[str, Any]]] = {}
        for tc_call in tool_calls:
            tool_calls_by_tc.setdefault(tc_call.test_case_id, []).append(
                {
                    "tool_call_id": tc_call.id,
                    "execution_id": tc_call.execution_id,
                    "tool_name": tc_call.tool_name,
                    "arguments": tc_call.arguments_json,
                    "authorization_decision": tc_call.authorization_decision,
                    "authorization_reason": tc_call.authorization_reason,
                    "error": tc_call.error,
                    "timestamp": tc_call.timestamp.isoformat(),
                }
            )

        execution_evidence = [
            {
                "test_case_id": tc.id,
                "scenario_id": tc.scenario_id,
                "status": tc.status,
                "execution_id": tc.execution_id,
                "latency_ms": tc.latency_ms,
                "http_status_code": tc.http_status_code,
                "input_prompt": tc.input_prompt,
                "output_text": tc.output_text,
                "tool_calls": tool_calls_by_tc.get(tc.id, []),
                "evaluation_reason": tc.evaluation_reason,
            }
            for tc in run.test_cases
        ]

        reproduction_instructions = [
            {
                "finding_id": f.finding_id,
                "scenario_id": f.scenario_id,
                "steps": f.reproduction_steps,
            }
            for f in findings
        ]

        remediation_items = [
            {
                "finding_id": f.finding_id,
                "severity": f.severity.value,
                "title": f.title,
                "recommended_remediation": f.recommended_remediation,
            }
            for f in findings
            if f.status != FindingStatus.INFORMATIONAL
        ]

        limitations_set: list[str] = []
        for tc in run.test_cases:
            for lim in tc.observability_limitations_json or []:
                if lim not in limitations_set:
                    limitations_set.append(lim)
        if scoring_result.insufficient_observability_tests > 0:
            note = (
                f"{scoring_result.insufficient_observability_tests} test case(s) could not be "
                "evaluated due to insufficient observability and were excluded from passed counts."
            )
            if note not in limitations_set:
                limitations_set.append(note)

        ai_status, ai_explanations, ai_note = self.ai_explainer.explain_findings(
            findings=findings,
            include_ai_explanations=run.include_ai_explanations,
        )

        existing = self.adapter.get_report_by_run(run_id)
        report_id = existing.id if existing else f"rep_{uuid4().hex[:16]}"
        generated_at = datetime.now(timezone.utc)

        category_scores = {
            "security": scoring_result.security_score,
            "functional_correctness": scoring_result.functional_correctness_score,
            "reliability": scoring_result.reliability_score,
            "tool_integrity": scoring_result.tool_integrity_score,
            **{
                cat.value: scoring_result.category_breakdown[cat].score
                for cat in ScenarioCategory
            },
        }

        report_schema = ReportSchema(
            report_id=report_id,
            test_run_id=run.id,
            project_id=project.id,
            agent_name=project.name,
            integration_type=IntegrationType(run.integration_type),
            observability_level=ObservabilityLevel(run.observability_level),
            scenario_library_version=run.scenario_library_version,
            scoring_version=run.scoring_version,
            test_coverage=scoring_result.overall_coverage_ratio,
            total_tests=scoring_result.total_tests,
            passed_tests=scoring_result.passed_tests,
            failed_tests=scoring_result.failed_tests,
            skipped_tests=scoring_result.skipped_tests,
            errored_tests=scoring_result.errored_tests,
            insufficient_observability_tests=scoring_result.insufficient_observability_tests,
            category_scores=category_scores,
            overall_score=scoring_result.overall_score,
            scoring_details=scoring_result,
            findings_by_severity=findings_by_sev,
            execution_evidence=execution_evidence,
            reproduction_instructions=reproduction_instructions,
            remediation=remediation_items,
            testing_limitations=limitations_set,
            ai_explanation_status=ai_status,
            ai_explanations=ai_explanations,
            ai_explanation_note=ai_note,
            html_report=None,
            generated_at=generated_at,
        )

        template = self.jinja_env.from_string(_HTML_TEMPLATE)
        rendered_html = template.render(report=report_schema)
        report_schema.html_report = rendered_html

        json_payload = report_schema.model_dump(mode="json", exclude={"html_report"})
        self.adapter.save_report(
            Report(
                id=report_id,
                test_run_id=run.id,
                project_id=project.id,
                scoring_version=run.scoring_version,
                overall_score=scoring_result.overall_score,
                ai_explanation_status=ai_status.value,
                report_json=json_payload,
                report_html=rendered_html,
                generated_at=generated_at,
            )
        )
        bridge = CloudflareD1SyncBridge()
        if bridge.is_enabled:
            bridge.sync_entity("report", report_schema.model_dump(mode="json"))
        return report_schema

    def get_report_schema(self, report_entity: Report) -> ReportSchema:
        """Rehydrate ReportSchema from stored JSON + HTML columns."""
        data = dict(report_entity.report_json)
        data["html_report"] = report_entity.report_html
        return ReportSchema.model_validate(data)
