"""Integration tests for health and project CRUD endpoints."""

import socket

import pytest
from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "AgentTrap"
    assert data["database_status"] == "connected"


def test_reference_project_crud(client: TestClient) -> None:
    create_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "Reference Support Agent",
            "description": "Local reference agent with full instrumentation",
            "integration_type": "reference_agent",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["id"].startswith("proj_")
    assert created["observability_level"] == "full_reference_instrumentation"

    list_resp = client.get("/api/v1/projects")
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    get_resp = client.get(f"/api/v1/projects/{created['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json()["name"] == "Reference Support Agent"

    del_resp = client.delete(f"/api/v1/projects/{created['id']}")
    assert del_resp.status_code == 204

    missing_resp = client.get(f"/api/v1/projects/{created['id']}")
    assert missing_resp.status_code == 404


def test_external_http_project_requires_authorization_and_blocks_ssrf(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Missing endpoint_authorized -> 422
    unauth_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "Unauthorized Target",
            "integration_type": "http",
            "target_url": "https://agent.example.com/invoke",
            "endpoint_authorized": False,
        },
    )
    assert unauth_resp.status_code == 422

    # Localhost SSRF blocked -> 403
    ssrf_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "Localhost SSRF",
            "integration_type": "http",
            "target_url": "http://127.0.0.1:9000/invoke",
            "endpoint_authorized": True,
        },
    )
    assert ssrf_resp.status_code == 403

    # Valid authorized public URL (mocking DNS resolution to public IP)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
    )
    ok_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "Authorized External Agent",
            "integration_type": "http",
            "target_url": "https://agent.example.com/invoke",
            "endpoint_authorized": True,
            "authorization_note": "Written permission ticket SEC-101",
            "auth_headers": {"Authorization": "Bearer secret-token-value"},
        },
    )
    assert ok_resp.status_code == 201
    body = ok_resp.json()
    assert body["observability_level"] == "black_box_http"
    assert body["has_auth_headers"] is True
    assert "secret-token-value" not in str(body)
