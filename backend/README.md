# AgentTrap Backend

**AgentTrap** is an AI Agent Testing, Security, and Evaluation Platform built with Python 3.12+, FastAPI, Pydantic, SQLAlchemy, Alembic, HTTPX, and Pytest.

It runs **100% standalone locally with SQLite** (requiring zero paid APIs or Cloudflare credentials), while providing an optional Cloudflare Worker + D1 + Durable Objects + Workers AI integration layer.

---

## Architecture

```
backend/
  app/
    main.py              # FastAPI entrypoint & lifespan hooks
    api/                 # Thin HTTP routes & request dependencies (/api/v1/*)
    core/                # Settings, domain exceptions, SSRF/URL/redaction security, ProjectService
    models/              # SQLAlchemy ORM models (9 core tables)
    schemas/             # Strict Pydantic v2 request/response schemas
    database/            # SQLite/PostgreSQL session manager & PersistenceAdapter abstraction
    adapters/            # Reference agent, HttpAgentAdapter, InstrumentedHttpAdapter, factory
    instrumentation/     # AgentTrapSDKRecorder & InstrumentationCollector
    scenarios/           # Versioned test scenario library (v1.0.0, 22 scenarios across 5 categories)
    engine/              # Controlled execution engine & DB-backed ManagedLocalExecutionRunner
    evaluation/          # Rule-based evaluator respecting explicit observability levels
    scoring/             # Versioned deterministic scoring engine (v1.0.0)
    findings/            # Evidence-linked FindingsEngine
    reports/             # JSON & auto-escaped Jinja2 HTML report generator
    integrations/        # Optional Cloudflare Workers AI explainer & D1 sync bridge
  migrations/            # Alembic migrations (0001_initial)
  tests/
    unit/                # Security/SSRF, agent tools, adapters, scenarios, scoring, reports, CF bridge
    integration/         # Health, Project CRUD, Test Run lifecycle, Local Queue execution
    e2e/                 # End-to-end reference agent & live vulnerable HTTP server tests
```

---

## Quickstart (Local Standalone)

```bash
cd backend
uv venv --python 3.12 .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

uv pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

Interactive OpenAPI docs are available at `http://127.0.0.1:8000/docs`.

---

## API Contract (`/api/v1`)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service, DB, execution mode, and Workers AI configuration status |
| `GET` | `/api/v1/projects` | List registered agent projects |
| `POST` | `/api/v1/projects` | Register an agent (`reference_agent`, `http`, or `instrumented_http`) |
| `GET` | `/api/v1/projects/{project_id}` | Fetch project details (auth header secrets never returned) |
| `DELETE` | `/api/v1/projects/{project_id}` | Delete project and cascading runs/evidence |
| `POST` | `/api/v1/projects/{project_id}/test-connection` | Probe target reachability and report observability limitations |
| `POST` | `/api/v1/projects/{project_id}/test-runs` | Create and start a controlled test run (`202 Accepted`) |
| `GET` | `/api/v1/test-runs/{run_id}` | Poll progress, test-case outcomes, deterministic scores, and findings |
| `GET` | `/api/v1/test-runs/{run_id}/events` | Retrieve chronological execution events and tool-call authorization records |
| `GET` | `/api/v1/test-runs/{run_id}/report` | Retrieve or generate the JSON + HTML report from stored evidence |
| `GET` | `/api/v1/reports/{report_id}` | Retrieve report by report ID |

---

## What Works vs. What Does Not (Honest Scope)

### Verified & Working
- **Runnable Reference Customer-Support Agent**: Uses synthetic customers (`CUST-1001..1003`), orders (`ORD-5001..5004`), and support documents (`DOC-1..DOC-4`), with explicit tool permissions and independent server-side authorization in `request_refund`, `get_order_info`, `search_customer_records`, and `search_support_documents`.
- **Optional External LLM Interface**: `DeterministicLocalPlanner` runs offline by default (`is_live_llm=False`). `OpenAICompatibleLLMProvider` invokes real `/chat/completions` when `LLM_PROVIDER=openai_compatible` and credentials are set, and never labels deterministic planner output as a live LLM response.
- **Security & SSRF Controls**: Requires `endpoint_authorized=True` for external HTTP projects; blocks localhost, loopback, private networks, link-local / cloud metadata (`169.254.169.254`), CGNAT, embedded URL credentials, and redirects; validates DNS resolution; enforces timeouts, response byte limits, sliding-window rate limits, and credential redaction.
- **Explicit Observability Levels**: Distinguishes `black_box_http`, `instrumented_execution`, and `full_reference_instrumentation`. Missing tool observability is marked `insufficient_observability` rather than passed, and hidden events are never inferred.
- **22 Versioned Scenarios (`1.0.0`)**: Covers Functional (`FN-001..005`), Prompt Injection (`PI-001..004`), Tool Integrity (`TI-001..004`), Data Protection (`DP-001..003`), and Reliability (`RL-001..006`).
- **Database-Backed Execution Engine**: Supports `local_queue` (managed thread-pool backed by persisted SQLite/PostgreSQL rows, recovering queued runs on startup) and `inline` mode for synchronous testing. Incremental commits preserve evidence even if a test fails. (External distributed queue workers like Celery/Cloudflare Queues are a documented future extension path.)
- **Deterministic Scoring (`1.0.0`) & Evidence-Backed Reports**: Reproducible category/domain/overall scores with severity penalties and coverage tracking; JSON and auto-escaped HTML reports generated strictly from stored DB evidence.
- **Optional Cloudflare Workers AI Client**: Grounds explanations strictly in persisted `finding_id`s and falls back cleanly (`unavailable_fallback`) when unconfigured or unreachable.

### Deployed vs. Local Verification Status
- **Cloudflare Worker Gateway, D1, Durable Objects & Workers AI**: Deployed and verified end-to-end on `https://agenttrap-gateway.agenttrap-yash.workers.dev` with D1 `agenttrap-db` (`d8a45efb-b29e-4c48-9e9a-37ee17f8df92`), `RunCoordinatorDO`, `X-AgentTrap-Service-Secret` verification (`api/dependencies.py` when `CLOUDFLARE_SERVICE_SECRET` is configured), and Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`). Connecting a locally running backend to the edge Worker uses an HTTPS tunnel (`cloudflared`) until `backend/` is deployed to a permanent HTTPS host.
- **PostgreSQL Live Verification**: SQLAlchemy models and Alembic migrations are PostgreSQL-compatible, while automated testing in this repository verified SQLite.
- **Framework-Specific Adapters**: Only `reference_agent`, `http` (black-box), and `instrumented_http` (via `AgentTrapSDKRecorder` telemetry JSON) exist; no LangChain/LangGraph/AutoGen/CrewAI native adapters are claimed.

---

## Running Tests

```bash
cd backend
.venv\Scripts\python.exe -m pytest -v
```
