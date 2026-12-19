"""FastAPI dependencies."""

import hmac

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import SecurityControlError
from app.core.project_service import ProjectService
from app.core.security import SlidingWindowRateLimiter
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.database.session import get_db
from app.engine.service import TestRunService

_rate_limiter: SlidingWindowRateLimiter | None = None


def get_rate_limiter() -> SlidingWindowRateLimiter:
    """Return singleton sliding-window rate limiter."""
    global _rate_limiter
    if _rate_limiter is None:
        _rate_limiter = SlidingWindowRateLimiter(
            max_requests_per_minute=get_settings().rate_limit_requests_per_minute
        )
    return _rate_limiter


def enforce_rate_limit(
    request: Request,
    limiter: SlidingWindowRateLimiter = Depends(get_rate_limiter),
) -> None:
    """Apply rate limit per client host for execution/connection endpoints."""
    client_host = request.client.host if request.client else "unknown"
    limiter.check(client_host)


def verify_service_secret(
    x_agenttrap_service_secret: str | None = Header(default=None),
) -> None:
    """Enforce Worker-to-Python shared secret when CLOUDFLARE_SERVICE_SECRET is set."""
    expected = get_settings().cloudflare_service_secret.strip()
    if not expected:
        return
    if not x_agenttrap_service_secret or not hmac.compare_digest(
        x_agenttrap_service_secret, expected
    ):
        raise SecurityControlError(
            "Invalid or missing Cloudflare service authentication secret",
            code="invalid_service_secret",
        )


def get_persistence_adapter(db: Session = Depends(get_db)) -> SQLAlchemyPersistenceAdapter:
    """Provide SQLAlchemy persistence adapter for the current request."""
    return SQLAlchemyPersistenceAdapter(db)


def get_project_service(
    adapter: SQLAlchemyPersistenceAdapter = Depends(get_persistence_adapter),
) -> ProjectService:
    """Provide ProjectService for route handlers."""
    return ProjectService(adapter)


def get_test_run_service(
    adapter: SQLAlchemyPersistenceAdapter = Depends(get_persistence_adapter),
) -> TestRunService:
    """Provide TestRunService for route handlers."""
    return TestRunService(adapter)
