"""Controlled HTTP bridge for syncing AgentTrap records to a Cloudflare Worker D1 binding."""

from __future__ import annotations

from typing import Any

import httpx

from app.core.config import Settings, get_settings
from app.core.security import safe_error_message, validate_external_url


class CloudflareD1SyncBridge:
    """Pushes persisted records to the Worker's /internal/d1/sync endpoint when configured."""

    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.transport = transport

    @property
    def is_enabled(self) -> bool:
        return bool(
            self.settings.cloudflare_d1_bridge_url.strip()
            and self.settings.cloudflare_service_secret.strip()
        )

    def sync_entity(self, entity_type: str, record: dict[str, Any]) -> tuple[bool, str]:
        """Sync a single persisted record to Cloudflare D1 via the Worker gateway."""
        if not self.is_enabled:
            return False, "Cloudflare D1 bridge not configured; running standalone."

        bridge_url = self.settings.cloudflare_d1_bridge_url.rstrip("/")
        validate_external_url(
            bridge_url,
            allow_http_localhost=self.settings.allow_http_localhost,
        )

        headers = {
            "Content-Type": "application/json",
            "X-AgentTrap-Service-Secret": self.settings.cloudflare_service_secret,
        }
        payload = {"entity_type": entity_type, "record": record}

        try:
            client_kwargs: dict[str, Any] = {"timeout": 10.0, "follow_redirects": False}
            if self.transport is not None:
                client_kwargs["transport"] = self.transport
            with httpx.Client(**client_kwargs) as client:
                resp = client.post(f"{bridge_url}/internal/d1/sync", headers=headers, json=payload)
                resp.raise_for_status()
            return True, f"Synced {entity_type} to Cloudflare D1 bridge"
        except Exception as exc:
            return False, f"Cloudflare D1 sync failed: {safe_error_message(exc)}"
