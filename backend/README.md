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
- **Upcoming Stages (2-9)**: Reference customer-support agent & mock tools, HTTP & instrumentation adapters, scenario engine, scoring & findings, reports, execution engine, Cloudflare integration, and E2E verification.
