"""FastAPI application entrypoint for AgentTrap."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api.router import api_router
from app.core.config import get_settings
from app.core.exceptions import AgentTrapError
from app.core.security import safe_error_message
from app.database.base import Base
from app.database.session import get_engine
from app.engine.runner import get_execution_runner
from app.models import entities  # noqa: F401
from app.schemas.common import ErrorResponse


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure local schema exists and recover queued runs on startup."""
    Base.metadata.create_all(bind=get_engine())
    runner = get_execution_runner()
    if get_settings().execution_mode == "local_queue":
        runner.recover_queued_runs()
    yield
    runner.shutdown(wait=True)


def create_app() -> FastAPI:
    """Build and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title="AgentTrap API",
        description=(
            "AI Agent Testing, Security and Evaluation Platform — "
            "controlled functional & adversarial testing, explicit observability, "
            "deterministic scoring, and evidence-backed reporting."
        ),
        version=__version__,
        lifespan=lifespan,
    )

    if settings.cors_origin_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origin_list,
            allow_credentials=False,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @app.exception_handler(AgentTrapError)
    async def agenttrap_error_handler(_request: Request, exc: AgentTrapError) -> JSONResponse:
        body = ErrorResponse(
            error=safe_error_message(exc),
            code=exc.code,
        )
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        body = ErrorResponse(
            error="Internal server error",
            code="internal_error",
            detail=safe_error_message(exc) if settings.debug else None,
        )
        return JSONResponse(status_code=500, content=body.model_dump())

    app.include_router(api_router, prefix=settings.api_v1_prefix)
    return app


app = create_app()
