"""Report retrieval endpoint."""

from fastapi import APIRouter

from app.core.exceptions import AgentTrapError
from app.schemas.reports import ReportMetadataResponse

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get(
    "/{report_id}",
    response_model=ReportMetadataResponse,
    summary="Get report by report ID",
)
def get_report(report_id: str) -> ReportMetadataResponse:
    """Retrieve a persisted JSON + HTML evaluation report."""
    raise AgentTrapError(
        "Report retrieval will be wired in Stage 7",
        code="not_implemented_stage1",
        status_code=501,
    )
