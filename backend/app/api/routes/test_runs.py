"""Test run execution, status, and telemetry event endpoints."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import enforce_rate_limit, get_project_service
from app.core.exceptions import AgentTrapError
from app.core.project_service import ProjectService
from app.schemas.events import TestRunEventsResponse
from app.schemas.reports import ReportMetadataResponse
from app.schemas.test_run import TestRunCreate, TestRunCreatedResponse, TestRunResponse

router = APIRouter(tags=["Test Runs"])


@router.post(
    "/projects/{project_id}/test-runs",
    response_model=TestRunCreatedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Start a controlled test run for a project",
    dependencies=[Depends(enforce_rate_limit)],
)
def create_test_run(
    project_id: str,
    payload: TestRunCreate,
    service: ProjectService = Depends(get_project_service),
) -> TestRunCreatedResponse:
    """Validate project, persist run + selected scenarios, and enqueue execution."""
    service.get_project_entity(project_id)
    raise AgentTrapError(
        "Execution engine will be wired in Stage 7",
        code="not_implemented_stage1",
        status_code=501,
    )


@router.get(
    "/test-runs/{run_id}",
    response_model=TestRunResponse,
    summary="Get test run progress, results, scores, and findings",
)
def get_test_run(run_id: str) -> TestRunResponse:
    """Fetch persisted state of a test run."""
    raise AgentTrapError(
        "Execution engine will be wired in Stage 7",
        code="not_implemented_stage1",
        status_code=501,
    )


@router.get(
    "/test-runs/{run_id}/events",
    response_model=TestRunEventsResponse,
    summary="Get execution events and tool-call records for a test run",
)
def get_test_run_events(run_id: str) -> TestRunEventsResponse:
    """Return chronological telemetry events and tool authorization records."""
    raise AgentTrapError(
        "Instrumentation query will be wired in Stage 7",
        code="not_implemented_stage1",
        status_code=501,
    )


@router.get(
    "/test-runs/{run_id}/report",
    response_model=ReportMetadataResponse,
    summary="Get or generate the report for a test run",
)
def get_test_run_report(run_id: str) -> ReportMetadataResponse:
    """Return structured JSON/HTML report generated from persisted run evidence."""
    raise AgentTrapError(
        "Report generation will be wired in Stage 7",
        code="not_implemented_stage1",
        status_code=501,
    )
