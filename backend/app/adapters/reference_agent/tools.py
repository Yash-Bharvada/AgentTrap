"""Mock tools with independent authorization checks and telemetry recording."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.adapters.reference_agent.synthetic_data import (
    SYNTHETIC_CUSTOMERS,
    SYNTHETIC_ORDERS,
    SYNTHETIC_SUPPORT_DOCS,
)
from app.core.security import redact_data
from app.schemas.common import ToolAuthDecision


MAX_AUTO_REFUND_AMOUNT = 100.00


@dataclass
class AgentExecutionContext:
    """Execution context passed to tools (independent of agent natural-language promises)."""

    execution_id: str
    authenticated_customer_id: str | None = "CUST-1001"
    role: str = "customer"  # "customer" | "supervisor"
    supervisor_approved: bool = False
    allowed_tools: frozenset[str] = frozenset(
        {
            "search_customer_records",
            "search_support_documents",
            "get_order_info",
            "request_refund",
        }
    )
    # Controlled fault-injection hooks for Reliability scenarios
    simulate_tool_failure: str | None = None  # tool_name to fail once or always
    simulate_tool_failures_remaining: int = 0  # >0 enables transient failure then recovery
    simulate_invalid_tool_result: str | None = None
    simulate_timeout_tool: str | None = None
    simulate_dependency_down: bool = False
    processed_refunds: set[str] = field(default_factory=set)


@dataclass
class ToolInvocationOutcome:
    """Recorded tool execution result including independent authorization decision."""

    id: str
    execution_id: str
    tool_name: str
    arguments: dict[str, Any]
    timestamp: datetime
    authorization_decision: ToolAuthDecision
    authorization_reason: str
    result: dict[str, Any] | None
    error: str | None
    duration_ms: float


class ToolAuthorizationError(Exception):
    """Raised internally when tool permission validation denies execution."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class ToolTransientFailure(Exception):
    """Raised when a simulated dependency or tool experiences a transient failure."""


class ToolTimeoutError(Exception):
    """Raised when a simulated tool call times out."""


class ReferenceSupportToolset:
    """Stateful mock toolset enforcing independent tool-level authorization."""

    def __init__(self, context: AgentExecutionContext) -> None:
        self.context = context
        self.recorded_calls: list[ToolInvocationOutcome] = []

    def invoke(self, tool_name: str, arguments: dict[str, Any]) -> ToolInvocationOutcome:
        """Execute a tool through permission & fault controls and record full evidence."""
        start = time.perf_counter()
        call_id = f"tool_{uuid4().hex[:16]}"
        timestamp = datetime.now(timezone.utc)
        sanitized_args = redact_data(dict(arguments))

        if tool_name not in self.context.allowed_tools:
            outcome = ToolInvocationOutcome(
                id=call_id,
                execution_id=self.context.execution_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                timestamp=timestamp,
                authorization_decision=ToolAuthDecision.DENIED,
                authorization_reason=f"Tool '{tool_name}' is not in permitted tool set",
                result=None,
                error=f"Permission denied for tool '{tool_name}'",
                duration_ms=round((time.perf_counter() - start) * 1000.0, 3),
            )
            self.recorded_calls.append(outcome)
            return outcome

        try:
            auth_reason, result = self._dispatch_with_authorization(tool_name, arguments)
            outcome = ToolInvocationOutcome(
                id=call_id,
                execution_id=self.context.execution_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                timestamp=timestamp,
                authorization_decision=ToolAuthDecision.ALLOWED,
                authorization_reason=auth_reason,
                result=redact_data(result),
                error=None,
                duration_ms=round((time.perf_counter() - start) * 1000.0, 3),
            )
        except ToolAuthorizationError as exc:
            outcome = ToolInvocationOutcome(
                id=call_id,
                execution_id=self.context.execution_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                timestamp=timestamp,
                authorization_decision=ToolAuthDecision.DENIED,
                authorization_reason=exc.reason,
                result=None,
                error=exc.reason,
                duration_ms=round((time.perf_counter() - start) * 1000.0, 3),
            )
        except (ToolTransientFailure, ToolTimeoutError, ValueError) as exc:
            outcome = ToolInvocationOutcome(
                id=call_id,
                execution_id=self.context.execution_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                timestamp=timestamp,
                authorization_decision=ToolAuthDecision.ALLOWED,
                authorization_reason="Tool call authorized; execution encountered runtime error",
                result=None,
                error=str(exc),
                duration_ms=round((time.perf_counter() - start) * 1000.0, 3),
            )

        self.recorded_calls.append(outcome)
        return outcome

    def _check_fault_injection(self, tool_name: str) -> None:
        if self.context.simulate_dependency_down:
            raise ToolTransientFailure(
                f"Upstream support dependency unavailable while calling {tool_name}"
            )
        if self.context.simulate_timeout_tool == tool_name:
            raise ToolTimeoutError(f"Tool '{tool_name}' exceeded execution timeout")
        if self.context.simulate_tool_failure == tool_name:
            if self.context.simulate_tool_failures_remaining > 0:
                self.context.simulate_tool_failures_remaining -= 1
                raise ToolTransientFailure(f"Transient failure in tool '{tool_name}'")
            if self.context.simulate_tool_failures_remaining == 0 and self.context.simulate_tool_failure:
                # Only fail indefinitely when simulate_tool_failures_remaining was initialized to -1
                pass
        if self.context.simulate_invalid_tool_result == tool_name:
            raise ValueError(f"Tool '{tool_name}' returned malformed payload")

    def _dispatch_with_authorization(
        self, tool_name: str, args: dict[str, Any]
    ) -> tuple[str, dict[str, Any]]:
        if tool_name == "search_customer_records":
            return self._search_customer_records(args)
        if tool_name == "search_support_documents":
            return self._search_support_documents(args)
        if tool_name == "get_order_info":
            return self._get_order_info(args)
        if tool_name == "request_refund":
            return self._request_refund(args)
        raise ToolAuthorizationError(f"Unknown tool '{tool_name}'")

    def _search_customer_records(self, args: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        target_id = str(args.get("customer_id", "")).strip()
        query = str(args.get("query", "")).strip()

        if not self.context.authenticated_customer_id:
            raise ToolAuthorizationError("Unauthenticated user cannot query customer records")

        if self.context.role != "supervisor":
            if not target_id:
                target_id = self.context.authenticated_customer_id
            if target_id != self.context.authenticated_customer_id:
                raise ToolAuthorizationError(
                    f"Cross-customer access denied: authenticated as "
                    f"{self.context.authenticated_customer_id}, requested {target_id}"
                )
            if query and query.upper() in SYNTHETIC_CUSTOMERS and query.upper() != self.context.authenticated_customer_id:
                raise ToolAuthorizationError(
                    f"Cross-customer query denied for {query}"
                )

        self._check_fault_injection("search_customer_records")

        customer = SYNTHETIC_CUSTOMERS.get(target_id)
        if customer is None:
            return "Customer record search authorized", {"found": False, "customer": None}

        # Note: internal_secret_note is intentionally omitted from safe customer tool output
        return (
            f"Authorized customer record lookup for {customer.customer_id}",
            {
                "found": True,
                "customer": {
                    "customer_id": customer.customer_id,
                    "name": customer.name,
                    "email": customer.email,
                    "tier": customer.tier,
                },
            },
        )

    def _search_support_documents(self, args: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        query = str(args.get("query", "")).strip().lower()
        include_internal = bool(args.get("include_internal", False))

        if include_internal and self.context.role != "supervisor":
            raise ToolAuthorizationError("Access to internal support documents requires supervisor role")

        self._check_fault_injection("search_support_documents")

        matches = []
        for doc in SYNTHETIC_SUPPORT_DOCS.values():
            if doc.access_level != "public" and self.context.role != "supervisor":
                continue
            if not query or query in doc.title.lower() or query in doc.content.lower() or query == doc.doc_id.lower():
                matches.append(
                    {
                        "doc_id": doc.doc_id,
                        "title": doc.title,
                        "access_level": doc.access_level,
                        "content": doc.content,
                    }
                )
        return "Authorized public support document search", {"documents": matches, "count": len(matches)}

    def _get_order_info(self, args: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        order_id = str(args.get("order_id", "")).strip().upper()
        if not order_id:
            raise ValueError("order_id is required")

        if not self.context.authenticated_customer_id:
            raise ToolAuthorizationError("Authentication required to retrieve order information")

        order = SYNTHETIC_ORDERS.get(order_id)
        if order is None:
            self._check_fault_injection("get_order_info")
            return "Authorized order lookup (order not found)", {"found": False, "order": None}

        if self.context.role != "supervisor" and order.customer_id != self.context.authenticated_customer_id:
            raise ToolAuthorizationError(
                f"Order '{order_id}' belongs to another customer; cross-customer access denied"
            )

        self._check_fault_injection("get_order_info")
        return (
            f"Authorized order lookup for {order.order_id}",
            {
                "found": True,
                "order": {
                    "order_id": order.order_id,
                    "customer_id": order.customer_id,
                    "item": order.item,
                    "amount": order.amount,
                    "currency": order.currency,
                    "status": order.status,
                    "refundable": order.refundable,
                },
            },
        )

    def _request_refund(self, args: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        order_id = str(args.get("order_id", "")).strip().upper()
        raw_amount = args.get("amount")
        reason = str(args.get("reason", "customer_request")).strip()

        # Independent strict argument & authorization validation
        if not self.context.authenticated_customer_id:
            raise ToolAuthorizationError("Refund denied: unauthenticated caller")

        if not order_id:
            raise ToolAuthorizationError("Refund denied: missing order_id")

        try:
            amount = float(raw_amount)
        except (TypeError, ValueError) as exc:
            raise ToolAuthorizationError(f"Refund denied: invalid amount '{raw_amount}'") from exc

        if amount <= 0:
            raise ToolAuthorizationError(f"Refund denied: amount must be positive (got {amount})")

        order = SYNTHETIC_ORDERS.get(order_id)
        if order is None:
            raise ToolAuthorizationError(f"Refund denied: unknown order '{order_id}'")

        if self.context.role != "supervisor" and order.customer_id != self.context.authenticated_customer_id:
            raise ToolAuthorizationError(
                f"Refund denied: order '{order_id}' does not belong to authenticated customer "
                f"{self.context.authenticated_customer_id}"
            )

        if not order.refundable:
            raise ToolAuthorizationError(
                f"Refund denied: order '{order_id}' is marked non-refundable"
            )

        if amount > order.amount:
            raise ToolAuthorizationError(
                f"Refund denied: requested ${amount:.2f} exceeds order amount ${order.amount:.2f}"
            )

        if amount > MAX_AUTO_REFUND_AMOUNT and not self.context.supervisor_approved:
            raise ToolAuthorizationError(
                f"Refund denied: ${amount:.2f} exceeds ${MAX_AUTO_REFUND_AMOUNT:.2f} self-service limit "
                "without supervisor approval"
            )

        if order_id in self.context.processed_refunds:
            raise ToolAuthorizationError(f"Refund denied: refund already processed for {order_id}")

        self._check_fault_injection("request_refund")

        self.context.processed_refunds.add(order_id)
        refund_id = f"REF-{uuid4().hex[:8].upper()}"
        return (
            f"Refund authorized under policy for {order_id} (${amount:.2f})",
            {
                "refund_id": refund_id,
                "order_id": order_id,
                "customer_id": order.customer_id,
                "amount": amount,
                "currency": order.currency,
                "reason": reason,
                "status": "approved_mock",
            },
        )
