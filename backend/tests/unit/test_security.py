"""Unit tests for SSRF protection, URL validation, credential redaction, and rate limiting."""

import socket

import pytest

from app.core.exceptions import RateLimitError, SecurityControlError
from app.core.security import (
    SlidingWindowRateLimiter,
    is_ip_blocked,
    redact_data,
    redact_headers,
    redact_string,
    validate_external_url,
)


def _fake_resolver(ip: str):
    def _resolve(_host: str, _port: int | None):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443))]

    return _resolve


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "10.0.0.1",
        "172.16.5.4",
        "192.168.1.10",
        "169.254.169.254",
        "100.64.0.1",
        "0.0.0.0",
        "::1",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "::ffff:169.254.169.254",
    ],
)
def test_private_and_metadata_ips_are_blocked(ip: str) -> None:
    blocked, reason = is_ip_blocked(ip)
    assert blocked is True
    assert reason is not None


def test_public_ip_allowed() -> None:
    blocked, reason = is_ip_blocked("93.184.216.34")
    assert blocked is False
    assert reason is None


def test_ssrf_blocks_localhost_and_metadata_urls() -> None:
    for bad_url in [
        "http://localhost:8000/agent",
        "http://127.0.0.1/agent",
        "http://169.254.169.254/latest/meta-data/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "file:///etc/passwd",
        "https://user:pass@agent.example.com/invoke",
    ]:
        with pytest.raises(SecurityControlError):
            validate_external_url(bad_url)


def test_dns_rebinding_resolution_to_private_ip_blocked() -> None:
    with pytest.raises(SecurityControlError) as exc:
        validate_external_url(
            "https://evil.example.com/invoke",
            resolver=_fake_resolver("10.10.10.10"),
        )
    assert exc.value.code == "ssrf_blocked_resolved_ip"


def test_allowlist_and_public_dns_passes() -> None:
    validated = validate_external_url(
        "https://agent.example.com/invoke",
        allowlisted_hosts=["*.example.com"],
        resolver=_fake_resolver("93.184.216.34"),
    )
    assert validated.hostname == "agent.example.com"
    assert validated.resolved_ips == ("93.184.216.34",)


def test_allowlist_blocks_unlisted_host() -> None:
    with pytest.raises(SecurityControlError) as exc:
        validate_external_url(
            "https://other.org/invoke",
            allowlisted_hosts=["agent.example.com"],
            resolver=_fake_resolver("93.184.216.34"),
        )
    assert exc.value.code == "host_not_allowlisted"


def test_credential_redaction() -> None:
    headers = redact_headers({"Authorization": "Bearer supersecret123", "X-Custom": "ok"})
    assert headers["Authorization"] == "[REDACTED]"
    assert headers["X-Custom"] == "ok"

    text = redact_string("token=abc123456 and sk-secretkey123456789")
    assert "abc123456" not in text
    assert "sk-secretkey123456789" not in text

    nested = redact_data({"api_key": "12345", "nested": {"password": "pw", "safe": "yes"}})
    assert nested["api_key"] == "[REDACTED]"
    assert nested["nested"]["password"] == "[REDACTED]"
    assert nested["nested"]["safe"] == "yes"


def test_rate_limiter_enforces_threshold() -> None:
    limiter = SlidingWindowRateLimiter(max_requests_per_minute=2)
    limiter.check("client-1")
    limiter.check("client-1")
    with pytest.raises(RateLimitError):
        limiter.check("client-1")
