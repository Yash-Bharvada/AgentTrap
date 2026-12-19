# AgentTrap Cloudflare Integration Layer

This directory contains the Cloudflare Worker API Gateway, D1 SQL schema, Durable Object coordinator, and Workers AI configuration for AgentTrap.

## Responsibility Split

- **Cloudflare Worker (`src/index.js`)**: Public `/api/v1/*` API gateway, optional `GATEWAY_API_KEY` authentication, rate limiting, D1 SQL binding persistence, Durable Object (`RunCoordinatorDO`) coordination, and authenticated forwarding (`X-AgentTrap-Service-Secret`) to the Python backend.
- **Python FastAPI (`../backend`)**: Agent execution, versioned test scenarios, instrumentation, deterministic evaluation, scoring, and JSON/HTML report generation. Runs 100% standalone locally with SQLite without any Cloudflare credentials.
- **Workers AI**: Optional evidence-bound explanations of recorded finding IDs (never invents findings or scores).

## Deployment Steps (Not Yet Deployed)

> **Status**: Implemented and locally verified (Python unit tests + `node --check src/index.js`). **Not yet deployed** to a live Cloudflare account.

```bash
cd cloudflare
npx wrangler d1 create agenttrap-db
# Update database_id in wrangler.toml, then apply migrations:
npx wrangler d1 migrations apply agenttrap-db --remote
npx wrangler secret put SERVICE_SECRET
# Optional gateway key:
npx wrangler secret put GATEWAY_API_KEY
npx wrangler deploy
```
