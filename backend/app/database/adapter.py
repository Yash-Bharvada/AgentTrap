"""Persistence adapter abstraction decoupling AgentTrap from Cloudflare D1."""

from __future__ import annotations

from typing import Any, Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import (
    ExecutionEvent,
    Finding,
    Project,
    Report,
    ScenarioVersion,
    ScoringVersion,
    TestCase,
    TestRun,
    ToolCall,
)


class PersistenceAdapter(Protocol):
    """Abstract storage operations used by services and the execution engine."""

    def create_project(self, project: Project) -> Project: ...
    def get_project(self, project_id: str) -> Project | None: ...
    def list_projects(self) -> list[Project]: ...
    def delete_project(self, project: Project) -> None: ...
    def get_test_run(self, run_id: str) -> TestRun | None: ...
    def get_report(self, report_id: str) -> Report | None: ...
    def get_report_by_run(self, run_id: str) -> Report | None: ...


class SQLAlchemyPersistenceAdapter:
    """Default SQLite / PostgreSQL persistence adapter via SQLAlchemy."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def create_project(self, project: Project) -> Project:
        self.db.add(project)
        self.db.commit()
        self.db.refresh(project)
        return project

    def get_project(self, project_id: str) -> Project | None:
        return self.db.get(Project, project_id)

    def list_projects(self) -> list[Project]:
        stmt = select(Project).order_by(Project.created_at.desc())
        return list(self.db.scalars(stmt).all())

    def delete_project(self, project: Project) -> None:
        self.db.delete(project)
        self.db.commit()

    def save_scenario_version(self, scenario_version: ScenarioVersion) -> ScenarioVersion:
        existing = self.db.scalar(
            select(ScenarioVersion).where(
                ScenarioVersion.scenario_id == scenario_version.scenario_id,
                ScenarioVersion.version == scenario_version.version,
            )
        )
        if existing is not None:
            return existing
        self.db.add(scenario_version)
        self.db.commit()
        self.db.refresh(scenario_version)
        return scenario_version

    def ensure_scoring_version(self, scoring_version: ScoringVersion) -> ScoringVersion:
        existing = self.db.get(ScoringVersion, scoring_version.version)
        if existing is not None:
            return existing
        self.db.add(scoring_version)
        self.db.commit()
        self.db.refresh(scoring_version)
        return scoring_version

    def create_test_run(self, test_run: TestRun, test_cases: list[TestCase]) -> TestRun:
        self.db.add(test_run)
        self.db.add_all(test_cases)
        self.db.commit()
        self.db.refresh(test_run)
        return test_run

    def get_test_run(self, run_id: str) -> TestRun | None:
        return self.db.get(TestRun, run_id)

    def update_test_run(self, test_run: TestRun) -> TestRun:
        self.db.add(test_run)
        self.db.commit()
        self.db.refresh(test_run)
        return test_run

    def update_test_case(self, test_case: TestCase) -> TestCase:
        self.db.add(test_case)
        self.db.commit()
        self.db.refresh(test_case)
        return test_case

    def add_execution_events(self, events: list[ExecutionEvent]) -> None:
        if not events:
            return
        self.db.add_all(events)
        self.db.commit()

    def add_tool_calls(self, tool_calls: list[ToolCall]) -> None:
        if not tool_calls:
            return
        self.db.add_all(tool_calls)
        self.db.commit()

    def add_findings(self, findings: list[Finding]) -> None:
        if not findings:
            return
        self.db.add_all(findings)
        self.db.commit()

    def list_events_for_run(self, run_id: str) -> list[ExecutionEvent]:
        stmt = (
            select(ExecutionEvent)
            .where(ExecutionEvent.run_id == run_id)
            .order_by(ExecutionEvent.sequence_no.asc(), ExecutionEvent.timestamp.asc())
        )
        return list(self.db.scalars(stmt).all())

    def list_tool_calls_for_run(self, run_id: str) -> list[ToolCall]:
        stmt = (
            select(ToolCall)
            .where(ToolCall.run_id == run_id)
            .order_by(ToolCall.timestamp.asc())
        )
        return list(self.db.scalars(stmt).all())

    def list_findings_for_run(self, run_id: str) -> list[Finding]:
        stmt = (
            select(Finding)
            .where(Finding.test_run_id == run_id)
            .order_by(Finding.created_at.asc())
        )
        return list(self.db.scalars(stmt).all())

    def save_report(self, report: Report) -> Report:
        existing = self.get_report_by_run(report.test_run_id)
        if existing is not None:
            existing.scoring_version = report.scoring_version
            existing.overall_score = report.overall_score
            existing.ai_explanation_status = report.ai_explanation_status
            existing.report_json = report.report_json
            existing.report_html = report.report_html
            existing.generated_at = report.generated_at
            self.db.commit()
            self.db.refresh(existing)
            return existing
        self.db.add(report)
        self.db.commit()
        self.db.refresh(report)
        return report

    def get_report(self, report_id: str) -> Report | None:
        return self.db.get(Report, report_id)

    def get_report_by_run(self, run_id: str) -> Report | None:
        stmt = select(Report).where(Report.test_run_id == run_id)
        return self.db.scalar(stmt)

    def commit_payload(self, obj: Any) -> None:
        self.db.add(obj)
        self.db.commit()
