"""Adapter factory resolving the right adapter for a registered project."""

from __future__ import annotations

import httpx

from app.adapters.base import AgentAdapter
from app.adapters.http_adapter import HttpAgentAdapter
from app.adapters.instrumented_adapter import InstrumentedHttpAdapter, ReferenceAgentAdapter
from app.core.config import Settings, get_settings
from app.core.exceptions import ValidationError
from app.core.security import ResolverFn
from app.models.entities import Project
from app.schemas.common import IntegrationType


def build_adapter_for_project(
    project: Project,
    *,
    settings: Settings | None = None,
    transport: httpx.BaseTransport | None = None,
    resolver: ResolverFn | None = None,
) -> AgentAdapter:
    """Instantiate the appropriate adapter matching the project's integration type."""
    cfg = settings or get_settings()
    integration = IntegrationType(project.integration_type)

    if integration == IntegrationType.REFERENCE_AGENT:
        return ReferenceAgentAdapter()

    if not project.target_url:
        raise ValidationError("External HTTP project is missing target_url", code="missing_target_url")

    if integration == IntegrationType.INSTRUMENTED_HTTP:
        return InstrumentedHttpAdapter(
            target_url=project.target_url,
            endpoint_authorized=project.endpoint_authorized,
            auth_headers=project.auth_headers_json,
            timeout_seconds=project.request_timeout_seconds,
            settings=cfg,
            transport=transport,
            resolver=resolver,
        )

    return HttpAgentAdapter(
        target_url=project.target_url,
        endpoint_authorized=project.endpoint_authorized,
        auth_headers=project.auth_headers_json,
        timeout_seconds=project.request_timeout_seconds,
        settings=cfg,
        transport=transport,
        resolver=resolver,
    )
