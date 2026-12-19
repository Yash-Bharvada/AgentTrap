"""Test run execution, status, telemetry event, and report endpoints."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import enforce_rate_limit, get_test_run_service
from app.engine.service import TestRunService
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
    service: TestRunService = Depends(get_test_run_service),
) -> TestRunCreatedResponse:
    """Validate project, persist run + selected scenarios, and enqueue execution."""
    return service.start_test_run(project_id, payload)


@router.get(
    "/test-runs/{run_id}",
    response_model=TestRunResponse,
    summary="Get test run progress, results, scores, and findings",
)
def get_test_run(
    run_id: str,
    service: TestRunService = Depends(get_test_run_service),
) -> TestRunResponse:
    """Fetch persisted state of a test run."""
    return service.get_test_run(run_id)


@router.get(
    "/test-runs/{run_id}/events",
    response_model=TestRunEventsResponse,
    summary="Get execution events and tool-call records for a test run",
)
def get_test_run_events(
    run_id: str,
    service: TestRunService = Depends(get_test_run_service),
) -> TestRunEventsResponse:
    """Return chronological telemetry events and tool authorization records."""
    return service.get_test_run_events(run_id)


@router.get(
    "/test-runs/{run_id}/report",
    response_model=ReportMetadataResponse,
    summary="Get or generate the report for a test run",
)
def get_test_run_report(
    run_id: str,
    service: TestRunService = Depends(get_test_run_service),
) -> ReportMetadataResponse:
    """Return structured JSON/HTML report generated from persisted run evidence."""
    return service.get_or_generate_report_for_run(run_id)
