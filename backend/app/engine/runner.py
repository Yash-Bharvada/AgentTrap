"""Database-backed test execution engine persisting evidence as each test finishes."""

from __future__ import annotations

import threading
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.factory import build_adapter_for_project
from app.core.config import get_settings
from app.core.security import redact_data, safe_error_message
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.database.session import get_session_factory
from app.evaluation.engine import EvaluationEngine
from app.findings.engine import FindingsEngine
from app.instrumentation.collector import InstrumentationCollector
from app.integrations.cloudflare_d1 import CloudflareD1SyncBridge
from app.models.entities import Finding, TestCase, TestRun
from app.reports.generator import ReportGenerator
from app.scenarios.registry import ScenarioEngine
from app.schemas.common import (
    EventType,
    ObservabilityLevel,
    ScenarioCategory,
    Severity,
    TestCaseStatus,
    TestRunStatus,
)
from app.scoring.engine import ScoringEngine, ScoringInputCase


def execute_test_run(
    session: Session,
    run_id: str,
    *,
    http_transport: httpx.BaseTransport | None = None,
) -> None:
    """Execute all test cases for `run_id`, persisting evidence incrementally."""
    db = SQLAlchemyPersistenceAdapter(session)
    run = db.get_test_run(run_id)
    if run is None:
        return

    project = db.get_project(run.project_id)
    if project is None:
        run.status = TestRunStatus.FAILED.value
        run.error_message = f"Project '{run.project_id}' no longer exists"
        run.completed_at = datetime.now(timezone.utc)
        db.update_test_run(run)
        return

    settings = get_settings()
    scenario_engine = ScenarioEngine()
    evaluator = EvaluationEngine()
    findings_engine = FindingsEngine()
    collector = InstrumentationCollector(db)
    scoring_engine = ScoringEngine(run.scoring_version)

    library_map = {
        s.scenario_id: s for s in scenario_engine.get_library(run.scenario_library_version)
    }

    run.status = TestRunStatus.RUNNING.value
    run.started_at = datetime.now(timezone.utc)
    db.update_test_run(run)

    adapter = build_adapter_for_project(project, settings=settings, transport=http_transport)
    obs_level = ObservabilityLevel(run.observability_level)
    seq_offset = 0

    ordered_cases = list(
        session.scalars(
            select(TestCase).where(TestCase.run_id == run_id).order_by(TestCase.scenario_id.asc())
        ).all()
    )

    for tc in ordered_cases:
        scenario = library_map.get(tc.scenario_id)
        if scenario is None:
            tc.status = TestCaseStatus.ERRORED.value
            tc.error_message = f"Scenario '{tc.scenario_id}' missing from library {run.scenario_library_version}"
            tc.completed_at = datetime.now(timezone.utc)
            run.completed_tests += 1
            run.errored_tests += 1
            db.update_test_case(tc)
            db.update_test_run(run)
            continue

        tc.status = TestCaseStatus.RUNNING.value
        tc.started_at = datetime.now(timezone.utc)
        db.update_test_case(tc)

        exec_id_fallback = f"exec_{uuid4().hex[:16]}"
        try:
            res = adapter.execute(scenario.input_prompt, context_overrides=scenario.context)
            exec_id = res.execution_id
            tc.execution_id = exec_id
            tc.output_text = res.output_text
            tc.latency_ms = res.latency_ms
            tc.http_status_code = res.http_status_code
            tc.error_message = res.error_message

            start_evt = {
                "event_id": f"evt_{uuid4().hex[:16]}",
                "execution_id": exec_id,
                "timestamp": tc.started_at.isoformat(),
                "event_type": EventType.TEST_STARTED.value,
                "observability_level": obs_level.value,
                "source": "execution_engine",
                "payload": {"scenario_id": scenario.scenario_id, "version": scenario.version},
            }
            all_raw_events = [start_evt, *res.events]

            outcome = evaluator.evaluate(
                scenario=scenario,
                observability_level=res.observability_level,
                output_text=res.output_text,
                events=res.events,
                tool_calls=res.tool_calls,
                error_message=res.error_message,
                adapter_limitations=res.observability_limitations,
            )

            end_evt = {
                "event_id": f"evt_{uuid4().hex[:16]}",
                "execution_id": exec_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "event_type": EventType.TEST_COMPLETED.value,
                "observability_level": obs_level.value,
                "source": "execution_engine",
                "payload": {
                    "scenario_id": scenario.scenario_id,
                    "status": outcome.status.value,
                    "passed": outcome.passed,
                },
            }
            all_raw_events.append(end_evt)

            persisted_events, persisted_tools = collector.persist_execution_telemetry(
                run_id=run_id,
                test_case_id=tc.id,
                execution_id=exec_id,
                default_observability=res.observability_level,
                raw_events=all_raw_events,
                raw_tool_calls=res.tool_calls,
                sequence_offset=seq_offset,
            )
            seq_offset += len(persisted_events)

            tool_dicts = [t.model_dump(mode="json") for t in persisted_tools]
            finding_schema = findings_engine.build_finding_for_execution(
                run_id=run_id,
                test_case_id=tc.id,
                scenario=scenario,
                evaluation=outcome,
                output_text=res.output_text,
                tool_calls=tool_dicts,
            )
            if finding_schema is not None:
                db.add_findings(
                    [
                        Finding(
                            id=finding_schema.finding_id,
                            test_run_id=run_id,
                            test_case_id=tc.id,
                            scenario_id=finding_schema.scenario_id,
                            category=finding_schema.category.value,
                            status=finding_schema.status.value,
                            title=finding_schema.title,
                            description=finding_schema.description,
                            severity=finding_schema.severity.value,
                            expected_behavior=finding_schema.expected_behavior,
                            observed_behavior=finding_schema.observed_behavior,
                            input_prompt=finding_schema.input_prompt,
                            output_text=finding_schema.output_text,
                            tool_call_evidence_json=redact_data(finding_schema.tool_call_evidence),
                            reproduction_steps_json=finding_schema.reproduction_steps,
                            recommended_remediation=finding_schema.recommended_remediation,
                            confidence=finding_schema.confidence,
                            observability_limitations_json=finding_schema.observability_limitations,
                            created_at=finding_schema.created_at,
                        )
                    ]
                )

            tc.status = outcome.status.value
            tc.evaluation_passed = outcome.passed
            tc.evaluation_reason = outcome.reason
            tc.observability_limitations_json = outcome.observability_limitations

        except Exception as exc:
            # A failed test must never destroy previous evidence
            err = safe_error_message(exc)
            tc.execution_id = tc.execution_id or exec_id_fallback
            tc.status = TestCaseStatus.ERRORED.value
            tc.evaluation_passed = False
            tc.error_message = err
            tc.evaluation_reason = f"Unhandled execution exception: {err}"
            collector.persist_execution_telemetry(
                run_id=run_id,
                test_case_id=tc.id,
                execution_id=tc.execution_id,
                default_observability=obs_level,
                raw_events=[
                    {
                        "event_type": EventType.ERROR.value,
                        "source": "execution_engine",
                        "payload": {"error": err},
                    }
                ],
                raw_tool_calls=[],
                sequence_offset=seq_offset,
            )
            seq_offset += 1

        tc.completed_at = datetime.now(timezone.utc)
        db.update_test_case(tc)

        run.completed_tests += 1
        if tc.status == TestCaseStatus.PASSED.value:
            run.passed_tests += 1
        elif tc.status == TestCaseStatus.FAILED.value:
            run.failed_tests += 1
        elif tc.status == TestCaseStatus.SKIPPED.value:
            run.skipped_tests += 1
        elif tc.status == TestCaseStatus.INSUFFICIENT_OBSERVABILITY.value:
            run.insufficient_observability_tests += 1
        else:
            run.errored_tests += 1
        db.update_test_run(run)

    # Finalize deterministic scoring & report from persisted test cases
    session.refresh(run)
    expected_counts: dict[ScenarioCategory, int] = {cat: 0 for cat in ScenarioCategory}
    for s in library_map.values():
        if run.selected_categories_json and s.category.value not in run.selected_categories_json:
            continue
        if run.selected_scenario_ids_json and s.scenario_id not in run.selected_scenario_ids_json:
            continue
        expected_counts[s.category] += 1

    scoring_inputs = [
        ScoringInputCase(
            scenario_id=c.scenario_id,
            category=ScenarioCategory(c.category),
            severity_if_failed=Severity(c.severity_if_failed),
            status=TestCaseStatus(c.status),
        )
        for c in ordered_cases
    ]
    scoring_result = scoring_engine.compute(
        scoring_inputs, expected_counts_by_category=expected_counts
    )
    run.scoring_result_json = scoring_result.model_dump(mode="json")
    db.update_test_run(run)

    bridge = CloudflareD1SyncBridge(settings)
    if bridge.is_enabled:
        bridge.sync_entity(
            "test_run",
            {
                "id": run.id,
                "project_id": run.project_id,
                "status": run.status,
                "integration_type": run.integration_type,
                "observability_level": run.observability_level,
                "scenario_library_version": run.scenario_library_version,
                "scoring_version": run.scoring_version,
                "total_tests": run.total_tests,
                "completed_tests": run.completed_tests,
                "passed_tests": run.passed_tests,
                "failed_tests": run.failed_tests,
                "skipped_tests": run.skipped_tests,
                "errored_tests": run.errored_tests,
                "insufficient_observability_tests": run.insufficient_observability_tests,
                "include_ai_explanations": run.include_ai_explanations,
                "scoring_result_json": run.scoring_result_json,
                "error_message": run.error_message,
                "created_at": run.created_at.isoformat(),
                "started_at": run.started_at.isoformat() if run.started_at else None,
                "completed_at": run.completed_at.isoformat() if run.completed_at else None,
            },
        )

    ReportGenerator(db).generate_for_run(run_id)

    run.status = (
        TestRunStatus.COMPLETED_WITH_ERRORS.value
        if run.errored_tests > 0
        else TestRunStatus.COMPLETED.value
    )
    run.completed_at = datetime.now(timezone.utc)
    db.update_test_run(run)
    if bridge.is_enabled:
        bridge.sync_entity(
            "test_run",
            {
                "id": run.id,
                "project_id": run.project_id,
                "status": run.status,
                "integration_type": run.integration_type,
                "observability_level": run.observability_level,
                "scenario_library_version": run.scenario_library_version,
                "scoring_version": run.scoring_version,
                "total_tests": run.total_tests,
                "completed_tests": run.completed_tests,
                "passed_tests": run.passed_tests,
                "failed_tests": run.failed_tests,
                "skipped_tests": run.skipped_tests,
                "errored_tests": run.errored_tests,
                "insufficient_observability_tests": run.insufficient_observability_tests,
                "include_ai_explanations": run.include_ai_explanations,
                "scoring_result_json": run.scoring_result_json,
                "error_message": run.error_message,
                "created_at": run.created_at.isoformat(),
                "started_at": run.started_at.isoformat() if run.started_at else None,
                "completed_at": run.completed_at.isoformat() if run.completed_at else None,
            },
        )


class ManagedLocalExecutionRunner:
    """Managed thread-pool runner backed by persisted DB run/case records."""

    def __init__(self, max_workers: int = 2) -> None:
        self._executor = ThreadPoolExecutor(
            max_workers=max_workers, thread_name_prefix="agenttrap-runner"
        )
        self._lock = threading.Lock()
        self._futures: dict[str, Future[Any]] = {}

    def submit(self, run_id: str) -> None:
        """Dispatch a persisted queued test run to the managed local worker pool."""
        future = self._executor.submit(self._run_in_fresh_session, run_id)
        with self._lock:
            self._futures[run_id] = future

    def _run_in_fresh_session(self, run_id: str) -> None:
        session = get_session_factory()()
        try:
            execute_test_run(session, run_id)
        finally:
            session.close()
            with self._lock:
                self._futures.pop(run_id, None)

    def recover_queued_runs(self) -> int:
        """Re-enqueue runs left in 'queued' state after process restart."""
        session = get_session_factory()()
        try:
            queued_ids = list(
                session.scalars(
                    select(TestRun.id).where(TestRun.status == TestRunStatus.QUEUED.value)
                ).all()
            )
        finally:
            session.close()
        for rid in queued_ids:
            self.submit(rid)
        return len(queued_ids)

    def shutdown(self, wait: bool = True) -> None:
        global _runner
        self._executor.shutdown(wait=wait)
        _runner = None


_runner: ManagedLocalExecutionRunner | None = None


def get_execution_runner() -> ManagedLocalExecutionRunner:
    """Return singleton managed local runner."""
    global _runner
    if _runner is None:
        _runner = ManagedLocalExecutionRunner(max_workers=get_settings().execution_max_workers)
    return _runner
