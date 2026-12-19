"""Main API v1 router."""

from fastapi import APIRouter

from app.api.routes import health, projects, reports, test_runs

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(projects.router)
api_router.include_router(test_runs.router)
api_router.include_router(reports.router)
