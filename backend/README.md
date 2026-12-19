# AgentTrap Backend

AI Agent Testing, Security, and Evaluation Platform backend built with Python 3.12+, FastAPI, Pydantic, SQLAlchemy, Alembic, HTTPX, and Pytest.

## Quickstart (Local Standalone)

```bash
cd backend
uv venv --python 3.12 .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
uv pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

## Current Implementation Status

- **Stage 1 (Done)**: Architecture, database models & Alembic migrations, SSRF/security controls, Pydantic schemas, Health & Project CRUD APIs.
- **Stage 2 (Done)**: Runnable customer-support reference agent with synthetic data, independent tool authorization (`request_refund`, `get_order_info`, `search_customer_records`, `search_support_documents`), deterministic local planner, and optional OpenAI-compatible LLM interface.
- **Stage 3 (Done)**: HTTP adapter (SSRF validation, redirect blocking, timeouts, response size limits), Instrumented HTTP adapter + SDK recorder, Reference agent adapter, Instrumentation collector, and `test-connection` endpoint.
- **Stage 4 (Done)**: Versioned scenario library (`v1.0.0`, 22 scenarios across Functional, Prompt Injection, Tool Integrity, Data Protection, and Reliability) and deterministic evidence-based evaluation engine.
- **Stage 5 (Done)**: Evidence-backed findings engine and versioned deterministic scoring engine (`1.0.0`) with strict missing-observation & coverage handling.
- **Stage 6 (Done)**: Structured JSON & auto-escaped HTML report generation from persisted test evidence, plus optional evidence-bound Cloudflare Workers AI explainer with deterministic fallback.
- **Stage 7 (Done)**: Database-backed execution engine (`inline` and managed `local_queue` worker pool), incremental evidence persistence, and full REST API contract (`/health`, `/projects`, `/test-connection`, `/test-runs`, `/events`, `/report`, `/reports/{id}`).
- **Upcoming Stages (8-9)**: Cloudflare integration layer (Worker gateway, D1 bridge/schema, Durable Objects coordination) and E2E verification.
