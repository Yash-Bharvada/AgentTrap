"""Project management service handling validation, SSRF checks, and persistence."""

from __future__ import annotations

from app.adapters.factory import build_adapter_for_project
from app.adapters.http_adapter import BLACK_BOX_LIMITATIONS
from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.security import redact_data, validate_external_url
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.integrations.cloudflare_d1 import CloudflareD1SyncBridge
from app.models.entities import Project
from app.schemas.common import IntegrationType, ObservabilityLevel
from app.schemas.project import (
    ConnectionTestResponse,
    ProjectCreate,
    ProjectListResponse,
    ProjectResponse,
    ProjectRunSummary,
)


def derive_observability_level(integration_type: IntegrationType) -> ObservabilityLevel:
    """Map integration type to explicit observability level without inferring hidden events."""
    if integration_type == IntegrationType.REFERENCE_AGENT:
        return ObservabilityLevel.FULL_REFERENCE_INSTRUMENTATION
    if integration_type == IntegrationType.INSTRUMENTED_HTTP:
        return ObservabilityLevel.INSTRUMENTED_EXECUTION
    return ObservabilityLevel.BLACK_BOX_HTTP


def project_to_response(project: Project) -> ProjectResponse:
    """Convert ORM Project into API response schema (never returning auth header secrets)."""
    meta = project.metadata_json or {}
    obs_level = ObservabilityLevel(project.observability_level)
    limitations: list[str] = []
    if obs_level == ObservabilityLevel.BLACK_BOX_HTTP:
        limitations = list(BLACK_BOX_LIMITATIONS)
    elif obs_level == ObservabilityLevel.INSTRUMENTED_EXECUTION:
        limitations = [
            "Instrumented HTTP captures execution events and tool calls explicitly emitted by the target SDK."
        ]

    ordered_runs = sorted(
        project.test_runs or [],
        key=lambda r: r.created_at,
        reverse=True,
    )
    run_summaries: list[ProjectRunSummary] = []
    score_history: list[dict[str, object]] = []
    finding_history: list[dict[str, object]] = []
    scenarios_executed = 0

    for run in ordered_runs:
        scenarios_executed += run.completed_tests
        run_findings = list(run.findings or [])
        sev_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
        for f in run_findings:
            if f.severity in sev_counts:
                sev_counts[f.severity] += 1
        score_val = None
        if isinstance(run.scoring_result_json, dict):
            score_val = run.scoring_result_json.get("overall_score")
        if score_val is not None:
            score_history.append(
                {
                    "recorded_at": (run.completed_at or run.created_at).isoformat(),
                    "score": round(float(score_val)),
                }
            )
        run_summaries.append(
            ProjectRunSummary(
                id=run.id,
                project_id=project.id,
                project_name=project.name,
                status=run.status,
                score=round(float(score_val), 2) if score_val is not None else None,
                finding_count=len(run_findings),
                started_at=run.started_at or run.created_at,
                completed_at=run.completed_at,
                total_scenarios=run.total_tests,
                completed_scenarios=run.completed_tests,
                passed_scenarios=run.passed_tests,
                failed_scenarios=run.failed_tests,
                report_id=run.report.id if run.report else None,
                severity_counts=sev_counts,
            )
        )
        for f in run_findings:
            if len(finding_history) < 20:
                finding_history.append(
                    {
                        "id": f.id,
                        "title": f.title,
                        "category": f.category,
                        "severity": f.severity,
                        "description": f.description,
                        "classification": (
                            "confirmed_failure"
                            if f.status == "confirmed"
                            else "suspected_issue"
                            if f.status == "suspected"
                            else f.status
                        ),
                        "status": f.status,
                    }
                )

    score_history.reverse()

    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        integration_type=IntegrationType(project.integration_type),
        observability_level=obs_level,
        target_url=project.target_url,
        endpoint_url=project.target_url or "reference://customer-support-agent",
        endpoint_authorized=project.endpoint_authorized,
        authorization_note=project.authorization_note,
        has_auth_headers=bool(project.auth_headers_json),
        request_timeout_seconds=project.request_timeout_seconds,
        status="active",
        framework=meta.get("framework") if isinstance(meta, dict) else None,
        total_runs=len(ordered_runs),
        scenarios_executed=scenarios_executed,
        last_run=run_summaries[0] if run_summaries else None,
        recent_runs=run_summaries[:10],
        score_history=score_history,
        finding_history=finding_history,
        observability_limitations=limitations,
        metadata=meta,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


class ProjectService:
    """Business logic for creating, inspecting, and deleting evaluated agent projects."""

    def __init__(self, adapter: SQLAlchemyPersistenceAdapter) -> None:
        self.adapter = adapter
        self.settings = get_settings()

    def create_project(self, payload: ProjectCreate) -> ProjectResponse:
        obs_level = derive_observability_level(payload.integration_type)

        if payload.integration_type in (IntegrationType.HTTP, IntegrationType.INSTRUMENTED_HTTP):
            assert payload.target_url is not None
            validate_external_url(
                payload.target_url,
                allowlisted_hosts=self.settings.allowlisted_hosts,
                allow_http_localhost=self.settings.allow_http_localhost,
                require_https=self.settings.require_https_external,
            )

        project = Project(
            name=payload.name.strip(),
            description=payload.description.strip(),
            integration_type=payload.integration_type.value,
            observability_level=obs_level.value,
            target_url=payload.target_url.strip() if payload.target_url else None,
            endpoint_authorized=payload.endpoint_authorized,
            authorization_note=payload.authorization_note,
            auth_headers_json=dict(payload.auth_headers),
            request_timeout_seconds=payload.request_timeout_seconds,
            metadata_json=redact_data(payload.metadata),
        )
        saved = self.adapter.create_project(project)
        resp = project_to_response(saved)
        bridge = CloudflareD1SyncBridge(self.settings)
        if bridge.is_enabled:
            bridge.sync_entity("project", resp.model_dump(mode="json"))
        return resp

    def list_projects(self) -> ProjectListResponse:
        items = [project_to_response(p) for p in self.adapter.list_projects()]
        return ProjectListResponse(projects=items, total=len(items))

    def get_project_entity(self, project_id: str) -> Project:
        project = self.adapter.get_project(project_id)
        if project is None:
            raise NotFoundError(f"Project '{project_id}' not found", code="project_not_found")
        return project

    def get_project(self, project_id: str) -> ProjectResponse:
        return project_to_response(self.get_project_entity(project_id))

    def delete_project(self, project_id: str) -> None:
        project = self.get_project_entity(project_id)
        self.adapter.delete_project(project)

    def test_connection(self, project_id: str) -> ConnectionTestResponse:
        project = self.get_project_entity(project_id)
        agent_adapter = build_adapter_for_project(project, settings=self.settings)
        outcome = agent_adapter.test_connection()
        return ConnectionTestResponse(
            project_id=project.id,
            success=outcome.success,
            integration_type=outcome.integration_type,
            observability_level=outcome.observability_level,
            status_code=outcome.status_code,
            latency_ms=outcome.latency_ms,
            resolved_ips=outcome.resolved_ips,
            message=outcome.message,
            observability_limitations=outcome.observability_limitations,
            checked_at=outcome.checked_at,
        )
