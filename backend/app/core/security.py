"""Security controls: URL validation, SSRF protection, DNS checks, rate limiting, and redaction."""

from __future__ import annotations

import ipaddress
import re
import socket
import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any, Callable
from urllib.parse import urlparse

from app.core.exceptions import RateLimitError, SecurityControlError

_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "ip6-localhost",
        "ip6-loopback",
        "metadata.google.internal",
        "metadata.goog",
        "metadata",
        "instance-data",
    }
)

_SENSITIVE_HEADER_NAMES = frozenset(
    {
        "authorization",
        "proxy-authorization",
        "x-api-key",
        "api-key",
        "x-auth-token",
        "x-cloudflare-service-secret",
        "cookie",
        "set-cookie",
        "x-secret",
    }
)

_SENSITIVE_KEY_FRAGMENTS = (
    "password",
    "secret",
    "token",
    "api_key",
    "apikey",
    "authorization",
    "credential",
    "private_key",
)

_CREDENTIAL_TEXT_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(Bearer\s+)[A-Za-z0-9._\-+/=]{6,}", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"(Basic\s+)[A-Za-z0-9+/=]{6,}", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"\b(sk-[A-Za-z0-9]{10,})\b"), "[REDACTED_KEY]"),
    (
        re.compile(
            r"((?:api[_-]?key|token|secret|password)\s*[=:]\s*['\"]?)([^\s'\",;}{]{4,})",
            re.IGNORECASE,
        ),
        r"\1[REDACTED]",
    ),
]

_CGNAT_NETWORK = ipaddress.ip_network("100.64.0.0/10")
_METADATA_NETWORK = ipaddress.ip_network("169.254.0.0/16")

ResolverFn = Callable[[str, int | None], list[tuple[Any, Any, Any, Any, tuple[Any, ...]]]]


@dataclass(frozen=True)
class ValidatedEndpoint:
    """Result of strict SSRF and URL validation."""

    url: str
    scheme: str
    hostname: str
    port: int
    resolved_ips: tuple[str, ...]


def is_ip_blocked(ip_str: str) -> tuple[bool, str | None]:
    """Return (blocked, reason) for a single IPv4 or IPv6 address string."""
    try:
        ip_obj = ipaddress.ip_address(ip_str.split("%", 1)[0])
    except ValueError:
        return True, f"Invalid IP address format: {ip_str}"

    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        ip_obj = ip_obj.ipv4_mapped

    if ip_obj.is_loopback:
        return True, "Loopback IP addresses are blocked"
    if ip_obj.is_private:
        return True, "Private network IP addresses are blocked"
    if ip_obj.is_link_local or ip_obj in _METADATA_NETWORK:
        return True, "Link-local / cloud metadata IP addresses are blocked"
    if ip_obj.is_multicast:
        return True, "Multicast IP addresses are blocked"
    if ip_obj.is_reserved:
        return True, "Reserved IP addresses are blocked"
    if ip_obj.is_unspecified:
        return True, "Unspecified IP addresses are blocked"
    if isinstance(ip_obj, ipaddress.IPv4Address) and ip_obj in _CGNAT_NETWORK:
        return True, "Carrier-grade NAT (100.64.0.0/10) addresses are blocked"
    if not ip_obj.is_global:
        return True, "Non-global IP addresses are blocked"

    return False, None


def _host_matches_allowlist(hostname: str, allowlist: list[str]) -> bool:
    host = hostname.lower().rstrip(".")
    for pattern in allowlist:
        norm = pattern.lower().rstrip(".")
        if norm.startswith("*."):
            suffix = norm[1:]  # ".example.com"
            if host.endswith(suffix) and host != suffix.lstrip("."):
                return True
        elif host == norm:
            return True
    return False


def validate_external_url(
    url: str,
    *,
    allowlisted_hosts: list[str] | None = None,
    allow_http_localhost: bool = False,
    require_https: bool = False,
    resolver: ResolverFn | None = None,
) -> ValidatedEndpoint:
    """Validate URL syntax, scheme, allowlist, and resolved IP addresses against SSRF."""
    if not url or not isinstance(url, str):
        raise SecurityControlError("Target endpoint URL is required", code="invalid_url")

    stripped = url.strip()
    if any(ch.isspace() for ch in stripped):
        raise SecurityControlError("Target URL must not contain whitespace", code="invalid_url")

    parsed = urlparse(stripped)
    scheme = parsed.scheme.lower()
    allowed_schemes = ("https",) if require_https else ("http", "https")
    if scheme not in allowed_schemes:
        raise SecurityControlError(
            f"Unsupported URL scheme '{scheme}'. Allowed: {', '.join(allowed_schemes)}",
            code="disallowed_scheme",
        )

    if parsed.username or parsed.password:
        raise SecurityControlError(
            "Embedded credentials in target URL are not permitted",
            code="embedded_credentials_blocked",
        )

    if not parsed.hostname:
        raise SecurityControlError("Target URL must include a valid hostname", code="invalid_url")

    hostname = parsed.hostname.lower().rstrip(".")
    port = parsed.port or (443 if scheme == "https" else 80)

    if allowlisted_hosts:
        if not _host_matches_allowlist(hostname, allowlisted_hosts):
            raise SecurityControlError(
                f"Target host '{hostname}' is not in ALLOWED_TARGET_HOSTS allowlist",
                code="host_not_allowlisted",
            )

    # Check explicit hostname blocklist (unless local development override explicitly enabled)
    is_local_host = hostname in {"localhost", "127.0.0.1", "::1"}
    if not (allow_http_localhost and is_local_host):
        if hostname in _BLOCKED_HOSTNAMES or hostname.endswith(".internal") or hostname.endswith(".local"):
            raise SecurityControlError(
                f"Blocked target hostname '{hostname}'",
                code="blocked_hostname",
            )

    # Direct IP literal check
    try:
        ipaddress.ip_address(hostname)
        ip_literal = True
    except ValueError:
        ip_literal = False

    resolved_ips: list[str] = []
    if ip_literal:
        if not (allow_http_localhost and hostname in {"127.0.0.1", "::1"}):
            blocked, reason = is_ip_blocked(hostname)
            if blocked:
                raise SecurityControlError(reason or "Blocked IP target", code="ssrf_blocked_ip")
        resolved_ips.append(hostname)
    else:
        resolve_fn = resolver or socket.getaddrinfo
        try:
            addr_info = resolve_fn(hostname, port)
        except OSError as exc:
            raise SecurityControlError(
                f"DNS resolution failed for '{hostname}': {exc}",
                code="dns_resolution_failed",
            ) from exc

        if not addr_info:
            raise SecurityControlError(
                f"DNS resolution returned no addresses for '{hostname}'",
                code="dns_resolution_failed",
            )

        for entry in addr_info:
            sockaddr = entry[4]
            if not sockaddr:
                continue
            ip_str = str(sockaddr[0])
            if not (allow_http_localhost and is_local_host and ip_str in {"127.0.0.1", "::1"}):
                blocked, reason = is_ip_blocked(ip_str)
                if blocked:
                    raise SecurityControlError(
                        f"Resolved address '{ip_str}' for '{hostname}' is blocked: {reason}",
                        code="ssrf_blocked_resolved_ip",
                    )
            if ip_str not in resolved_ips:
                resolved_ips.append(ip_str)

        if not resolved_ips:
            raise SecurityControlError(
                f"No valid IP addresses resolved for '{hostname}'",
                code="dns_resolution_failed",
            )

    return ValidatedEndpoint(
        url=stripped,
        scheme=scheme,
        hostname=hostname,
        port=port,
        resolved_ips=tuple(resolved_ips),
    )


def redact_string(value: str) -> str:
    """Redact common bearer tokens, API keys, and credential assignments from text."""
    redacted = value
    for pattern, replacement in _CREDENTIAL_TEXT_PATTERNS:
        redacted = pattern.sub(replacement, redacted)
    return redacted


def redact_headers(headers: dict[str, str] | None) -> dict[str, str]:
    """Return a copy of HTTP headers with sensitive credentials redacted."""
    if not headers:
        return {}
    sanitized: dict[str, str] = {}
    for key, val in headers.items():
        if key.lower() in _SENSITIVE_HEADER_NAMES:
            sanitized[key] = "[REDACTED]"
        else:
            sanitized[key] = redact_string(str(val))
    return sanitized


def redact_data(data: Any) -> Any:
    """Recursively redact sensitive fields and credential strings inside nested data."""
    if isinstance(data, dict):
        sanitized: dict[str, Any] = {}
        for k, v in data.items():
            key_lower = str(k).lower()
            if key_lower in _SENSITIVE_HEADER_NAMES or any(
                frag in key_lower for frag in _SENSITIVE_KEY_FRAGMENTS
            ):
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = redact_data(v)
        return sanitized
    if isinstance(data, list):
        return [redact_data(item) for item in data]
    if isinstance(data, tuple):
        return [redact_data(item) for item in data]
    if isinstance(data, str):
        return redact_string(data)
    return data


def safe_error_message(exc: Exception) -> str:
    """Produce a sanitized error string without leaking internal credentials."""
    msg = redact_string(str(exc))
    if len(msg) > 500:
        return msg[:497] + "..."
    return msg


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding window rate limiter (60s window)."""

    def __init__(self, max_requests_per_minute: int = 60, window_seconds: float = 60.0) -> None:
        self.max_requests = max_requests_per_minute
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        """Record a hit for `key` or raise RateLimitError if exceeded."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                raise RateLimitError(
                    f"Rate limit exceeded for '{key}' ({self.max_requests} req/{int(self.window_seconds)}s)"
                )
            bucket.append(now)

    def reset(self, key: str | None = None) -> None:
        """Reset recorded hits (primarily for testing)."""
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)
