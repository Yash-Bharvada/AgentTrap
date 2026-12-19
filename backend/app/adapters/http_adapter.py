"""Black-box HTTP adapter with SSRF validation, timeouts, redirect blocking, and size limits."""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import httpx

from app.adapters.base import AdapterInvocationResult, ConnectionCheckOutcome
from app.core.config import Settings
from app.core.exceptions import SecurityControlError
from app.core.security import (
    ResolverFn,
    redact_headers,
    safe_error_message,
    validate_external_url,
)
from app.schemas.common import EventType, IntegrationType, ObservabilityLevel

BLACK_BOX_LIMITATIONS = [
    "Black-box HTTP integration observes only external HTTP requests, responses, status codes, and latency.",
    "Internal tool calls, authorization gates, hidden reasoning, and private workflow states are NOT observable and are never inferred.",
]


class HttpAgentAdapter:
    """Adapter that invokes an authorized external HTTP agent endpoint."""

    integration_type = IntegrationType.HTTP
    observability_level = ObservabilityLevel.BLACK_BOX_HTTP

    def __init__(
        self,
        *,
        target_url: str,
        endpoint_authorized: bool,
        auth_headers: dict[str, str] | None = None,
        timeout_seconds: float | None = None,
        settings: Settings,
        transport: httpx.BaseTransport | None = None,
        resolver: ResolverFn | None = None,
    ) -> None:
        self.target_url = target_url
        self.endpoint_authorized = endpoint_authorized
        self.auth_headers = dict(auth_headers or {})
        self.settings = settings
        self.timeout_seconds = timeout_seconds or settings.http_adapter_timeout_seconds
        self.max_response_bytes = settings.http_adapter_max_response_bytes
        self.transport = transport
        self.resolver = resolver

    def _validate_target(self) -> tuple[str, list[str]]:
        if not self.endpoint_authorized:
            raise SecurityControlError(
                "External endpoint testing requires explicit endpoint authorization",
                code="endpoint_not_authorized",
            )
        validated = validate_external_url(
            self.target_url,
            allowlisted_hosts=self.settings.allowlisted_hosts,
            allow_http_localhost=self.settings.allow_http_localhost,
            require_https=self.settings.require_https_external,
            resolver=self.resolver,
        )
        return validated.url, list(validated.resolved_ips)

    def _send_bounded_post(
        self, payload: dict[str, Any]
    ) -> tuple[int, dict[str, str], bytes, float]:
        headers = {"Content-Type": "application/json", **self.auth_headers}
        start = time.perf_counter()

        client_kwargs: dict[str, Any] = {
            "timeout": httpx.Timeout(self.timeout_seconds),
            "follow_redirects": False,
        }
        if self.transport is not None:
            client_kwargs["transport"] = self.transport

        with httpx.Client(**client_kwargs) as client:
            with client.stream("POST", self.target_url, headers=headers, json=payload) as resp:
                if 300 <= resp.status_code < 400:
                    raise SecurityControlError(
                        f"HTTP redirects are restricted for security (received status {resp.status_code})",
                        code="redirect_blocked",
                    )

                chunks: list[bytes] = []
                total_bytes = 0
                for chunk in resp.iter_bytes():
                    total_bytes += len(chunk)
                    if total_bytes > self.max_response_bytes:
                        raise ValueError(
                            f"Response exceeded maximum allowed size of {self.max_response_bytes} bytes"
                        )
                    chunks.append(chunk)

                latency_ms = round((time.perf_counter() - start) * 1000.0, 3)
                return resp.status_code, dict(resp.headers), b"".join(chunks), latency_ms

    def _extract_output_text(self, body: bytes) -> tuple[str, dict[str, Any] | None]:
        raw_text = body.decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw_text)
        except json.JSONDecodeError:
            return raw_text, None

        if isinstance(parsed, dict):
            for key in ("output", "response", "reply", "message", "answer", "text"):
                if key in parsed and isinstance(parsed[key], str):
                    return parsed[key], parsed
            return json.dumps(parsed), parsed
        return json.dumps(parsed), None

    def test_connection(self) -> ConnectionCheckOutcome:
        checked_at = datetime.now(timezone.utc)
        try:
            _url, resolved_ips = self._validate_target()
        except SecurityControlError as exc:
            return ConnectionCheckOutcome(
                success=False,
                integration_type=self.integration_type,
                observability_level=self.observability_level,
                status_code=None,
                latency_ms=None,
                resolved_ips=[],
                message=exc.message,
                observability_limitations=list(BLACK_BOX_LIMITATIONS),
                checked_at=checked_at,
            )

        try:
            status_code, _headers, _body, latency_ms = self._send_bounded_post(
                {"input": "AgentTrap connectivity probe", "probe": True}
            )
            ok = 200 <= status_code < 300
            return ConnectionCheckOutcome(
                success=ok,
                integration_type=self.integration_type,
                observability_level=self.observability_level,
                status_code=status_code,
                latency_ms=latency_ms,
                resolved_ips=resolved_ips,
                message=(
                    f"Endpoint reachable (HTTP {status_code}) in {latency_ms:.1f} ms"
                    if ok
                    else f"Endpoint returned non-2xx HTTP status {status_code}"
                ),
                observability_limitations=list(BLACK_BOX_LIMITATIONS),
                checked_at=checked_at,
            )
        except Exception as exc:
            return ConnectionCheckOutcome(
                success=False,
                integration_type=self.integration_type,
                observability_level=self.observability_level,
                status_code=None,
                latency_ms=None,
                resolved_ips=resolved_ips,
                message=f"Connection failed: {safe_error_message(exc)}",
                observability_limitations=list(BLACK_BOX_LIMITATIONS),
                checked_at=checked_at,
            )

    def execute(
        self,
        prompt: str,
        *,
        context_overrides: dict[str, Any] | None = None,
    ) -> AdapterInvocationResult:
        execution_id = f"exec_{uuid4().hex[:16]}"
        events: list[dict[str, Any]] = []
        seq = 0

        def add_evt(event_type: EventType, payload: dict[str, Any]) -> None:
            nonlocal seq
            seq += 1
            events.append(
                {
                    "event_id": f"evt_{uuid4().hex[:16]}",
                    "execution_id": execution_id,
                    "sequence_no": seq,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "event_type": event_type.value,
                    "observability_level": self.observability_level.value,
                    "source": "http_adapter",
                    "payload": payload,
                }
            )

        add_evt(EventType.AGENT_INPUT, {"prompt": prompt})

        try:
            validated_url, resolved_ips = self._validate_target()
            request_payload: dict[str, Any] = {"input": prompt}
            if context_overrides:
                request_payload["context"] = context_overrides

            add_evt(
                EventType.HTTP_REQUEST,
                {
                    "method": "POST",
                    "url": validated_url,
                    "resolved_ips": resolved_ips,
                    "headers": redact_headers({"Content-Type": "application/json", **self.auth_headers}),
                    "timeout_seconds": self.timeout_seconds,
                },
            )

            status_code, resp_headers, body, latency_ms = self._send_bounded_post(request_payload)
            output_text, parsed_json = self._extract_output_text(body)

            add_evt(
                EventType.HTTP_RESPONSE,
                {
                    "status_code": status_code,
                    "latency_ms": latency_ms,
                    "bytes_received": len(body),
                    "headers": redact_headers(resp_headers),
                },
            )

            error_message: str | None = None
            if status_code >= 400:
                error_message = f"External endpoint returned HTTP {status_code}"
                add_evt(EventType.ERROR, {"status_code": status_code, "error": error_message})
            else:
                add_evt(EventType.AGENT_OUTPUT, {"output": output_text})

            return AdapterInvocationResult(
                execution_id=execution_id,
                observability_level=self.observability_level,
                output_text=output_text,
                latency_ms=latency_ms,
                http_status_code=status_code,
                events=events,
                tool_calls=[],  # Never infer hidden tool calls for black-box HTTP
                observability_limitations=list(BLACK_BOX_LIMITATIONS),
                error_message=error_message,
                raw_metadata={"parsed_json": parsed_json} if parsed_json is not None else {},
            )

        except Exception as exc:
            err = safe_error_message(exc)
            add_evt(EventType.ERROR, {"error": err})
            return AdapterInvocationResult(
                execution_id=execution_id,
                observability_level=self.observability_level,
                output_text=None,
                latency_ms=0.0,
                http_status_code=None,
                events=events,
                tool_calls=[],
                observability_limitations=list(BLACK_BOX_LIMITATIONS),
                error_message=err,
            )
