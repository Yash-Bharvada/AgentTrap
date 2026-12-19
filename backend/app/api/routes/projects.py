"""Project registration, retrieval, deletion, and connection testing endpoints."""

from fastapi import APIRouter, Depends, Response, status

from app.api.dependencies import enforce_rate_limit, get_project_service
from app.core.exceptions import AgentTrapError
from app.core.project_service import ProjectService
from app.schemas.project import (
    ConnectionTestResponse,
    ProjectCreate,
    ProjectListResponse,
    ProjectResponse,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get(
    "",
    response_model=ProjectListResponse,
    summary="List registered projects",
)
def list_projects(
    service: ProjectService = Depends(get_project_service),
) -> ProjectListResponse:
    """Return all registered agent evaluation projects."""
    return service.list_projects()


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register an agent or endpoint project",
)
def create_project(
    payload: ProjectCreate,
    service: ProjectService = Depends(get_project_service),
) -> ProjectResponse:
    """Validate configuration (including SSRF controls for external URLs) and create project."""
    return service.create_project(payload)


@router.get(
    "/{project_id}",
    response_model=ProjectResponse,
    summary="Get project details",
)
def get_project(
    project_id: str,
    service: ProjectService = Depends(get_project_service),
) -> ProjectResponse:
    """Fetch a single project by ID."""
    return service.get_project(project_id)


@router.delete(
    "/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a project",
)
def delete_project(
    project_id: str,
    service: ProjectService = Depends(get_project_service),
) -> Response:
    """Delete a project and its associated evaluation runs."""
    service.delete_project(project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{project_id}/test-connection",
    response_model=ConnectionTestResponse,
    summary="Test connection and observability for a project",
    dependencies=[Depends(enforce_rate_limit)],
)
def test_project_connection(
    project_id: str,
    service: ProjectService = Depends(get_project_service),
) -> ConnectionTestResponse:
    """Verify agent reachability and report explicit observability limitations."""
    service.get_project_entity(project_id)
    raise AgentTrapError(
        "Adapter connection testing will be wired in Stage 3",
        code="not_implemented_stage1",
        status_code=501,
    )
