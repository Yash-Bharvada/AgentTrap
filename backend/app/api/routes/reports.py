"""Report retrieval endpoint."""

from fastapi import APIRouter, Depends

from app.api.dependencies import get_test_run_service
from app.engine.service import TestRunService
from app.schemas.reports import ReportMetadataResponse

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get(
    "/{report_id}",
    response_model=ReportMetadataResponse,
    summary="Get report by report ID",
)
def get_report(
    report_id: str,
    service: TestRunService = Depends(get_test_run_service),
) -> ReportMetadataResponse:
    """Retrieve a persisted JSON + HTML evaluation report."""
    return service.get_report(report_id)
