"""Main API v1 router."""

from fastapi import APIRouter, Depends

from app.api.dependencies import verify_service_secret
from app.api.routes import health, projects, reports, test_runs

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(projects.router, dependencies=[Depends(verify_service_secret)])
api_router.include_router(test_runs.router, dependencies=[Depends(verify_service_secret)])
api_router.include_router(reports.router, dependencies=[Depends(verify_service_secret)])
