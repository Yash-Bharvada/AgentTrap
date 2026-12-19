"""Integration tests for full test-run API, local queue runner, events, and reports."""

import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_full_test_run_lifecycle_and_report_api(client: TestClient) -> None:
    proj = client.post(
        "/api/v1/projects",
        json={"name": "Support Reference", "integration_type": "reference_agent"},
    ).json()

    run_resp = client.post(
        f"/api/v1/projects/{proj['id']}/test-runs",
        json={"include_ai_explanations": False},
    )
    assert run_resp.status_code == 202
    created = run_resp.json()
    run_id = created["run_id"]
    assert created["total_tests"] == 22

    # Poll run state
    run_data = client.get(f"/api/v1/test-runs/{run_id}").json()
    assert run_data["status"] == "completed"
    assert run_data["completed_tests"] == 22
    assert run_data["passed_tests"] == 22
    assert run_data["failed_tests"] == 0
    assert run_data["progress_percent"] == 100.0
    assert run_data["scoring"]["overall_score"] == 100.0
    assert run_data["report_id"] is not None

    # Check telemetry events & tool calls
    events_data = client.get(f"/api/v1/test-runs/{run_id}/events").json()
    assert events_data["observability_level"] == "full_reference_instrumentation"
    assert events_data["total_events"] > 50
    assert any(tc["authorization_decision"] == "denied" for tc in events_data["tool_calls"])

    # Fetch report by run_id and by report_id
    rep_by_run = client.get(f"/api/v1/test-runs/{run_id}/report")
    assert rep_by_run.status_code == 200
    report = rep_by_run.json()["report"]
    assert report["overall_score"] == 100.0
    assert report["ai_explanation_status"] == "disabled"
    assert "AgentTrap Security" in report["html_report"]

    rep_by_id = client.get(f"/api/v1/reports/{report['report_id']}")
    assert rep_by_id.status_code == 200
    assert rep_by_id.json()["report"]["report_id"] == report["report_id"]


def test_local_queue_background_execution_mode(
    test_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("EXECUTION_MODE", "local_queue")
    get_settings.cache_clear()

    with TestClient(create_app()) as q_client:
        proj = q_client.post(
            "/api/v1/projects",
            json={"name": "Queued Agent", "integration_type": "reference_agent"},
        ).json()

        resp = q_client.post(
            f"/api/v1/projects/{proj['id']}/test-runs",
            json={"scenario_ids": ["FN-001", "TI-001", "RL-001"]},
        )
        assert resp.status_code == 202
        run_id = resp.json()["run_id"]

        deadline = time.monotonic() + 10.0
        final_data = None
        while time.monotonic() < deadline:
            data = q_client.get(f"/api/v1/test-runs/{run_id}").json()
            if data["status"] == "completed":
                final_data = data
                break
            time.sleep(0.05)

        assert final_data is not None
        assert final_data["passed_tests"] == 3
        assert final_data["report_id"] is not None

    get_settings.cache_clear()
