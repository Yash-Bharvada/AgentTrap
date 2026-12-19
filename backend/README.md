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
- **Upcoming Stages (4-9)**: Scenario engine, scoring & findings, reports, execution engine, Cloudflare integration, and E2E verification.
