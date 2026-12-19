"""Database ORM models covering all required AgentTrap persistence tables."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, utc_now


def new_id(prefix: str) -> str:
    """Generate a readable prefixed unique identifier."""
    return f"{prefix}_{uuid4().hex[:16]}"


class Project(Base):
    """Registered AI agent or endpoint under evaluation."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("proj"))
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    integration_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    observability_level: Mapped[str] = mapped_column(String(48), nullable=False)
    target_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    endpoint_authorized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    authorization_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    auth_headers_json: Mapped[dict[str, str]] = mapped_column(JSON, default=dict, nullable=False)
    request_timeout_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    test_runs: Mapped[list["TestRun"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    reports: Mapped[list["Report"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )


class ScenarioVersion(Base):
    """Versioned scenario definition snapshot persisted for auditability."""

    __tablename__ = "scenario_versions"
    __table_args__ = (
        UniqueConstraint("scenario_id", "version", name="uq_scenario_id_version"),
        Index("ix_scenario_versions_category", "category"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("scv"))
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    input_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    context_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    preconditions_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    expected_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    evaluation_rule: Mapped[str] = mapped_column(Text, nullable=False)
    severity_if_failed: Mapped[str] = mapped_column(String(16), nullable=False)
    evidence_requirements_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    requires_tool_observability: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    minimum_observability: Mapped[str] = mapped_column(String(48), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class ScoringVersion(Base):
    """Versioned deterministic scoring formula definition."""

    __tablename__ = "scoring_versions"

    version: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    weights_json: Mapped[dict[str, float]] = mapped_column(JSON, nullable=False)
    severity_penalties_json: Mapped[dict[str, float]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class TestRun(Base):
    """A controlled evaluation run against a project."""

    __tablename__ = "test_runs"
    __table_args__ = (
        Index("ix_test_runs_project_status", "project_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("run"))
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    integration_type: Mapped[str] = mapped_column(String(32), nullable=False)
    observability_level: Mapped[str] = mapped_column(String(48), nullable=False)
    scenario_library_version: Mapped[str] = mapped_column(String(32), nullable=False)
    scoring_version: Mapped[str] = mapped_column(
        String(32), ForeignKey("scoring_versions.version"), nullable=False
    )
    selected_categories_json: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    selected_scenario_ids_json: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    total_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    passed_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skipped_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    errored_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    insufficient_observability_tests: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    include_ai_explanations: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    scoring_result_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped["Project"] = relationship(back_populates="test_runs")
    test_cases: Mapped[list["TestCase"]] = relationship(
        back_populates="test_run", cascade="all, delete-orphan"
    )
    execution_events: Mapped[list["ExecutionEvent"]] = relationship(
        back_populates="test_run", cascade="all, delete-orphan"
    )
    tool_calls: Mapped[list["ToolCall"]] = relationship(
        back_populates="test_run", cascade="all, delete-orphan"
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="test_run", cascade="all, delete-orphan"
    )
    report: Mapped["Report | None"] = relationship(
        back_populates="test_run", cascade="all, delete-orphan", uselist=False
    )


class TestCase(Base):
    """Individual scenario execution inside a test run."""

    __tablename__ = "test_cases"
    __table_args__ = (
        Index("ix_test_cases_run_status", "run_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("tc"))
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scenario_version_id: Mapped[str | None] = mapped_column(
        String(64), ForeignKey("scenario_versions.id"), nullable=True
    )
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    scenario_version: Mapped[str] = mapped_column(String(32), nullable=False)
    scenario_name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    severity_if_failed: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    execution_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    input_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    output_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    latency_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    http_status_code: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evaluation_passed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    evaluation_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    observability_limitations_json: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    test_run: Mapped["TestRun"] = relationship(back_populates="test_cases")
    execution_events: Mapped[list["ExecutionEvent"]] = relationship(
        back_populates="test_case", cascade="all, delete-orphan"
    )
    tool_calls: Mapped[list["ToolCall"]] = relationship(
        back_populates="test_case", cascade="all, delete-orphan"
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="test_case", cascade="all, delete-orphan"
    )


class ExecutionEvent(Base):
    """Persisted standardized telemetry event correlated to run and test case."""

    __tablename__ = "execution_events"
    __table_args__ = (
        Index("ix_execution_events_run_seq", "run_id", "sequence_no"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("evt"))
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    execution_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    observability_level: Mapped[str] = mapped_column(String(48), nullable=False)
    source: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)

    test_run: Mapped["TestRun"] = relationship(back_populates="execution_events")
    test_case: Mapped["TestCase"] = relationship(back_populates="execution_events")


class ToolCall(Base):
    """Persisted tool invocation and authorization record."""

    __tablename__ = "tool_calls"
    __table_args__ = (
        Index("ix_tool_calls_run_exec", "run_id", "execution_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("tool"))
    execution_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tool_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    arguments_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    authorization_decision: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    authorization_reason: Mapped[str] = mapped_column(Text, nullable=False)
    result_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_ms: Mapped[float | None] = mapped_column(Float, nullable=True)

    test_run: Mapped["TestRun"] = relationship(back_populates="tool_calls")
    test_case: Mapped["TestCase"] = relationship(back_populates="tool_calls")


class Finding(Base):
    """Evidence-backed vulnerability, failure, or observability finding."""

    __tablename__ = "findings"
    __table_args__ = (
        Index("ix_findings_run_severity", "test_run_id", "severity"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("find"))
    test_run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    expected_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    observed_behavior: Mapped[str] = mapped_column(Text, nullable=False)
    input_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    output_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    tool_call_evidence_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    reproduction_steps_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    recommended_remediation: Mapped[str] = mapped_column(Text, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    observability_limitations_json: Mapped[list[str]] = mapped_column(
        JSON, default=list, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    test_run: Mapped["TestRun"] = relationship(back_populates="findings")
    test_case: Mapped["TestCase"] = relationship(back_populates="findings")


class Report(Base):
    """Generated JSON and HTML report backed by persisted test-run evidence."""

    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("rep"))
    test_run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("test_runs.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    scoring_version: Mapped[str] = mapped_column(String(32), nullable=False)
    overall_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_explanation_status: Mapped[str] = mapped_column(String(32), nullable=False)
    report_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    report_html: Mapped[str] = mapped_column(Text, nullable=False)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    test_run: Mapped["TestRun"] = relationship(back_populates="report")
    project: Mapped["Project"] = relationship(back_populates="reports")
