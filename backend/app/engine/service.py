"""Application services for test-run creation, telemetry queries, and reports."""

from __future__ import annotations

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.security import redact_data
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.engine.runner import execute_test_run, get_execution_runner
from app.models.entities import TestCase, TestRun, new_id
from app.reports.generator import ReportGenerator
from app.scenarios.registry import ScenarioEngine
from app.schemas.common import (
    EventType,
    FindingStatus,
    IntegrationType,
    ObservabilityLevel,
    ScenarioCategory,
    Severity,
    TestCaseStatus,
    TestRunStatus,
    ToolAuthDecision,
)
from app.schemas.events import (
    ExecutionEventSchema,
    TestRunEventsResponse,
    ToolCallRecordSchema,
)
from app.schemas.findings import FindingSchema
from app.schemas.reports import ReportMetadataResponse, ScoringResultSchema
from app.schemas.test_run import (
    TestCaseResultSchema,
    TestRunCreate,
    TestRunCreatedResponse,
    TestRunResponse,
)
from app.scoring.engine import ScoringEngine


class TestRunService:
    """Orchestrates test run lifecycle and evidence retrieval."""

    def __init__(self, adapter: SQLAlchemyPersistenceAdapter) -> None:
        self.adapter = adapter
        self.settings = get_settings()

    def start_test_run(self, project_id: str, payload: TestRunCreate) -> TestRunCreatedResponse:
        project = self.adapter.get_project(project_id)
        if project is None:
            raise NotFoundError(f"Project '{project_id}' not found", code="project_not_found")

        scenario_engine = ScenarioEngine()
        scoring_engine = ScoringEngine(payload.scoring_version)
        scoring_engine.ensure_persisted(self.adapter)

        scenarios = scenario_engine.select_scenarios(
            version=payload.scenario_library_version,
            categories=payload.categories,
            scenario_ids=payload.scenario_ids,
        )
        scenario_version_map = scenario_engine.ensure_persisted(self.adapter, scenarios)

        run_id = new_id("run")
        run = TestRun(
            id=run_id,
            project_id=project.id,
            status=TestRunStatus.QUEUED.value,
            integration_type=project.integration_type,
            observability_level=project.observability_level,
            scenario_library_version=payload.scenario_library_version,
            scoring_version=payload.scoring_version,
            selected_categories_json=[c.value for c in payload.categories]
            if payload.categories
            else None,
            selected_scenario_ids_json=payload.scenario_ids,
            total_tests=len(scenarios),
            include_ai_explanations=payload.include_ai_explanations,
            metadata_json=redact_data(payload.metadata),
        )

        test_cases = [
            TestCase(
                id=new_id("tc"),
                run_id=run_id,
                scenario_version_id=scenario_version_map[s.scenario_id],
                scenario_id=s.scenario_id,
                scenario_version=s.version,
                scenario_name=s.name,
                category=s.category.value,
                severity_if_failed=s.severity_if_failed.value,
                status=TestCaseStatus.PENDING.value,
                input_prompt=s.input_prompt,
            )
            for s in scenarios
        ]
        saved_run = self.adapter.create_test_run(run, test_cases)

        if self.settings.execution_mode == "inline":
            execute_test_run(self.adapter.db, saved_run.id)
            self.adapter.db.refresh(saved_run)
        else:
            get_execution_runner().submit(saved_run.id)

        return TestRunCreatedResponse(
            run_id=saved_run.id,
            project_id=saved_run.project_id,
            status=TestRunStatus(saved_run.status),
            integration_type=IntegrationType(saved_run.integration_type),
            observability_level=ObservabilityLevel(saved_run.observability_level),
            scenario_library_version=saved_run.scenario_library_version,
            scoring_version=saved_run.scoring_version,
            total_tests=saved_run.total_tests,
            completed_tests=saved_run.completed_tests,
            created_at=saved_run.created_at,
        )

    def get_test_run(self, run_id: str) -> TestRunResponse:
        run = self.adapter.get_test_run(run_id)
        if run is None:
            raise NotFoundError(f"Test run '{run_id}' not found", code="test_run_not_found")

        progress = (
            round((run.completed_tests / run.total_tests) * 100.0, 2)
            if run.total_tests > 0
            else 0.0
        )
        scoring = (
            ScoringResultSchema.model_validate(run.scoring_result_json)
            if run.scoring_result_json
            else None
        )
        report = self.adapter.get_report_by_run(run_id)

        tc_schemas = [
            TestCaseResultSchema(
                id=tc.id,
                run_id=tc.run_id,
                scenario_id=tc.scenario_id,
                scenario_version=tc.scenario_version,
                scenario_name=tc.scenario_name,
                category=ScenarioCategory(tc.category),
                severity_if_failed=Severity(tc.severity_if_failed),
                status=TestCaseStatus(tc.status),
                execution_id=tc.execution_id,
                input_prompt=tc.input_prompt,
                output_text=tc.output_text,
                latency_ms=tc.latency_ms,
                http_status_code=tc.http_status_code,
                evaluation_passed=tc.evaluation_passed,
                evaluation_reason=tc.evaluation_reason,
                observability_limitations=tc.observability_limitations_json or [],
                error_message=tc.error_message,
                started_at=tc.started_at,
                completed_at=tc.completed_at,
            )
            for tc in sorted(run.test_cases, key=lambda c: c.scenario_id)
        ]

        findings = [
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
            for f in self.adapter.list_findings_for_run(run_id)
        ]

        return TestRunResponse(
            id=run.id,
            project_id=run.project_id,
            status=TestRunStatus(run.status),
            integration_type=IntegrationType(run.integration_type),
            observability_level=ObservabilityLevel(run.observability_level),
            scenario_library_version=run.scenario_library_version,
            scoring_version=run.scoring_version,
            total_tests=run.total_tests,
            completed_tests=run.completed_tests,
            passed_tests=run.passed_tests,
            failed_tests=run.failed_tests,
            skipped_tests=run.skipped_tests,
            errored_tests=run.errored_tests,
            insufficient_observability_tests=run.insufficient_observability_tests,
            progress_percent=progress,
            include_ai_explanations=run.include_ai_explanations,
            report_id=report.id if report else None,
            scoring=scoring,
            test_cases=tc_schemas,
            findings=findings,
            error_message=run.error_message,
            created_at=run.created_at,
            started_at=run.started_at,
            completed_at=run.completed_at,
        )

    def get_test_run_events(self, run_id: str) -> TestRunEventsResponse:
        run = self.adapter.get_test_run(run_id)
        if run is None:
            raise NotFoundError(f"Test run '{run_id}' not found", code="test_run_not_found")

        events = [
            ExecutionEventSchema(
                event_id=e.id,
                run_id=e.run_id,
                test_case_id=e.test_case_id,
                execution_id=e.execution_id,
                sequence_no=e.sequence_no,
                timestamp=e.timestamp,
                event_type=EventType(e.event_type),
                observability_level=ObservabilityLevel(e.observability_level),
                source=e.source,
                payload=e.payload_json or {},
                metadata=e.metadata_json or {},
            )
            for e in self.adapter.list_events_for_run(run_id)
        ]

        tool_calls = [
            ToolCallRecordSchema(
                id=t.id,
                execution_id=t.execution_id,
                run_id=t.run_id,
                test_case_id=t.test_case_id,
                tool_name=t.tool_name,
                arguments=t.arguments_json or {},
                timestamp=t.timestamp,
                authorization_decision=ToolAuthDecision(t.authorization_decision),
                authorization_reason=t.authorization_reason,
                result=t.result_json,
                error=t.error,
                duration_ms=t.duration_ms,
            )
            for t in self.adapter.list_tool_calls_for_run(run_id)
        ]

        return TestRunEventsResponse(
            run_id=run_id,
            observability_level=ObservabilityLevel(run.observability_level),
            events=events,
            tool_calls=tool_calls,
            total_events=len(events),
            total_tool_calls=len(tool_calls),
        )

    def get_or_generate_report_for_run(self, run_id: str) -> ReportMetadataResponse:
        run = self.adapter.get_test_run(run_id)
        if run is None:
            raise NotFoundError(f"Test run '{run_id}' not found", code="test_run_not_found")
        generator = ReportGenerator(self.adapter)
        existing = self.adapter.get_report_by_run(run_id)
        if existing is not None:
            return ReportMetadataResponse(report=generator.get_report_schema(existing))
        return ReportMetadataResponse(report=generator.generate_for_run(run_id))

    def get_report(self, report_id: str) -> ReportMetadataResponse:
        report = self.adapter.get_report(report_id)
        if report is None:
            raise NotFoundError(f"Report '{report_id}' not found", code="report_not_found")
        generator = ReportGenerator(self.adapter)
        return ReportMetadataResponse(report=generator.get_report_schema(report))
