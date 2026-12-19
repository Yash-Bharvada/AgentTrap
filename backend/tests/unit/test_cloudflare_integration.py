"""Unit tests for Cloudflare D1 sync bridge and Worker service authentication."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.integrations.cloudflare_d1 import CloudflareD1SyncBridge
from app.main import create_app


def test_d1_sync_bridge_disabled_in_standalone_mode() -> None:
    bridge = CloudflareD1SyncBridge(Settings(cloudflare_d1_bridge_url="", cloudflare_service_secret=""))
    ok, msg = bridge.sync_entity("project", {"id": "proj_1"})
    assert ok is False
    assert "standalone" in msg.lower()


def test_d1_sync_bridge_sends_service_secret_when_configured() -> None:
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["secret"] = request.headers.get("X-AgentTrap-Service-Secret")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(200, json={"ok": True})

    bridge = CloudflareD1SyncBridge(
        Settings(
            cloudflare_d1_bridge_url="https://gateway.example.com",
            cloudflare_service_secret="shared-secret-xyz",
            allow_http_localhost=False,
        ),
        transport=httpx.MockTransport(handler),
    )
    # Note: validate_external_url resolves DNS; use monkeypatch or public-ip literal for bridge URL
    bridge.settings = Settings(
        cloudflare_d1_bridge_url="https://93.184.216.34",
        cloudflare_service_secret="shared-secret-xyz",
    )
    ok, _msg = bridge.sync_entity("project", {"id": "proj_1", "name": "Test"})
    assert ok is True
    assert captured["secret"] == "shared-secret-xyz"
    assert captured["body"]["entity_type"] == "project"


def test_service_secret_enforcement_on_api_routes(
    test_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CLOUDFLARE_SERVICE_SECRET", "worker-secret-123")
    get_settings.cache_clear()

    with TestClient(create_app()) as secured_client:
        # Health stays open
        assert secured_client.get("/api/v1/health").status_code == 200

        # Protected endpoints reject missing or wrong secret
        assert secured_client.get("/api/v1/projects").status_code == 403
        assert (
            secured_client.get(
                "/api/v1/projects", headers={"X-AgentTrap-Service-Secret": "wrong"}
            ).status_code
            == 403
        )
        assert (
            secured_client.get(
                "/api/v1/projects", headers={"X-AgentTrap-Service-Secret": "worker-secret-123"}
            ).status_code
            == 200
        )

    get_settings.cache_clear()
