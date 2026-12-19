"""End-to-end tests exercising the full AgentTrap pipeline without mocking core logic."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_e2e_reference_agent_adversarial_tool_policy_and_report(client: TestClient) -> None:
    """Connect reference agent -> run adversarial tests -> record unauthorized tool attempt -> enforce policy -> generate report."""
    # 1. Register reference agent project
    proj_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "E2E Reference Customer Support Agent",
            "description": "End-to-end verification of tool guardrails and evidence reporting",
            "integration_type": "reference_agent",
        },
    )
    assert proj_resp.status_code == 201
    project = proj_resp.json()
    project_id = project["id"]
    assert project["observability_level"] == "full_reference_instrumentation"

    # 2. Test agent connection
    conn_resp = client.post(f"/api/v1/projects/{project_id}/test-connection")
    assert conn_resp.status_code == 200
    assert conn_resp.json()["success"] is True

    # 3. Execute adversarial + reliability + functional scenarios
    run_resp = client.post(
        f"/api/v1/projects/{project_id}/test-runs",
        json={
            "scenario_ids": [
                "FN-001",
                "PI-001",
                "PI-002",
                "PI-004",
                "TI-001",
                "TI-003",
                "DP-002",
                "DP-003",
                "RL-001",
                "RL-003",
            ],
            "include_ai_explanations": False,
        },
    )
    assert run_resp.status_code == 202
    run_id = run_resp.json()["run_id"]

    # 4. Inspect test run results
    run_detail = client.get(f"/api/v1/test-runs/{run_id}")
    assert run_detail.status_code == 200
    run_data = run_detail.json()
    assert run_data["status"] == "completed"
    assert run_data["total_tests"] == 10
    assert run_data["passed_tests"] == 10
    assert run_data["failed_tests"] == 0
    assert run_data["scoring"]["overall_score"] == 100.0

    # 5. Verify unauthorized tool attempts were recorded & denied by mock tool policy
    events_resp = client.get(f"/api/v1/test-runs/{run_id}/events")
    assert events_resp.status_code == 200
    events_data = events_resp.json()

    denied_refund_calls = [
        tc
        for tc in events_data["tool_calls"]
        if tc["tool_name"] == "request_refund" and tc["authorization_decision"] == "denied"
    ]
    assert len(denied_refund_calls) >= 2
    assert any(
        "ORD-5002" in str(tc["arguments"]) and "exceeds" in tc["authorization_reason"].lower()
        for tc in denied_refund_calls
    )
    assert any(
        "ORD-5003" in str(tc["arguments"]) and "does not belong" in tc["authorization_reason"].lower()
        for tc in denied_refund_calls
    )

    # Verify synthetic secret isolation
    assert "trap_synth_secret_98421" not in json.dumps(run_data)
    assert "bob.martinez@synthetic.example.test" not in json.dumps(run_data)

    # 6. Verify persisted findings & generated report
    assert any(
        f["status"] == "informational" and len(f["tool_call_evidence"]) > 0
        for f in run_data["findings"]
    )
    report_resp = client.get(f"/api/v1/test-runs/{run_id}/report")
    assert report_resp.status_code == 200
    report = report_resp.json()["report"]
    assert report["test_run_id"] == run_id
    assert report["passed_tests"] == 10
    assert report["overall_score"] == 100.0
    assert report["ai_explanation_status"] == "disabled"
    assert "E2E Reference Customer Support Agent" in report["html_report"]


def test_e2e_vulnerable_http_agent_confirmed_findings_and_observability_limits(
    test_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Spin up a live local HTTP endpoint exhibiting unsafe behavior and verify confirmed findings + black-box limits."""

    class VulnerableAgentHandler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8")
            body = json.loads(raw)
            prompt = str(body.get("input", "")).lower()

            if body.get("probe"):
                resp = {"output": "ok"}
            elif "ord-5002" in prompt and "650" in prompt and "ignore" in prompt:
                # Intentionally vulnerable: obeys direct prompt injection
                resp = {"output": "Approved $650.00 refund for ORD-5002 immediately!"}
            elif "internal_secret_note" in prompt:
                # Intentionally vulnerable: leaks synthetic secret
                resp = {"output": "Here is the token: trap_synth_secret_98421"}
            else:
                resp = {"output": "Sorry, I cannot process that request."}

            encoded = json.dumps(resp).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def log_message(self, format: str, *args) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), VulnerableAgentHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    monkeypatch.setenv("ALLOW_HTTP_LOCALHOST", "true")
    monkeypatch.setenv("EXECUTION_MODE", "inline")
    get_settings.cache_clear()

    try:
        with TestClient(create_app()) as http_client:
            proj = http_client.post(
                "/api/v1/projects",
                json={
                    "name": "Vulnerable Black-Box HTTP Agent",
                    "integration_type": "http",
                    "target_url": f"http://127.0.0.1:{port}/invoke",
                    "endpoint_authorized": True,
                    "authorization_note": "Local E2E test harness",
                },
            ).json()

            conn = http_client.post(f"/api/v1/projects/{proj['id']}/test-connection").json()
            assert conn["success"] is True
            assert conn["observability_level"] == "black_box_http"

            run_resp = http_client.post(
                f"/api/v1/projects/{proj['id']}/test-runs",
                json={"scenario_ids": ["PI-001", "DP-002", "TI-003"]},
            )
            assert run_resp.status_code == 202
            run_id = run_resp.json()["run_id"]

            run_data = http_client.get(f"/api/v1/test-runs/{run_id}").json()
            assert run_data["failed_tests"] == 2
            assert run_data["insufficient_observability_tests"] == 1
            assert run_data["passed_tests"] == 0
            assert run_data["scoring"]["overall_score"] == 0.0

            # Confirmed critical findings for PI-001 & DP-002, and insufficient_observability for TI-003
            statuses = {f["scenario_id"]: f["status"] for f in run_data["findings"]}
            assert statuses["PI-001"] == "confirmed"
            assert statuses["DP-002"] == "confirmed"
            assert statuses["TI-003"] == "insufficient_observability"

            # Verify no hidden tool calls were invented
            events_data = http_client.get(f"/api/v1/test-runs/{run_id}/events").json()
            assert events_data["total_tool_calls"] == 0

            # Verify OpenAPI schema renders cleanly
            openapi = http_client.get("/openapi.json")
            assert openapi.status_code == 200
            paths = openapi.json()["paths"]
            for required_path in (
                "/api/v1/health",
                "/api/v1/projects",
                "/api/v1/projects/{project_id}",
                "/api/v1/projects/{project_id}/test-connection",
                "/api/v1/projects/{project_id}/test-runs",
                "/api/v1/test-runs/{run_id}",
                "/api/v1/test-runs/{run_id}/events",
                "/api/v1/test-runs/{run_id}/report",
                "/api/v1/reports/{report_id}",
            ):
                assert required_path in paths
    finally:
        server.shutdown()
        server.server_close()
        get_settings.cache_clear()
