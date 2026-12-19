"""Health check endpoint."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import __version__
from app.core.config import get_settings
from app.database.session import get_db
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health check",
    responses={
        200: {
            "description": "Service and database health status",
            "content": {
                "application/json": {
                    "example": {
                        "status": "ok",
                        "service": "AgentTrap",
                        "version": "0.1.0",
                        "environment": "development",
                        "database_status": "connected",
                        "execution_mode": "local_queue",
                        "cloudflare_ai_configured": False,
                        "timestamp": "2026-12-19T11:00:00Z",
                    }
                }
            },
        }
    },
)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API availability and database connectivity."""
    settings = get_settings()
    db_status = "connected"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"

    return HealthResponse(
        status="ok" if db_status == "connected" else "degraded",
        service=settings.app_name,
        version=__version__,
        environment=settings.app_env,
        database_status=db_status,
        execution_mode=settings.execution_mode,
        cloudflare_ai_configured=bool(
            settings.cloudflare_account_id and settings.cloudflare_api_token
        ),
        timestamp=datetime.now(timezone.utc),
    )
