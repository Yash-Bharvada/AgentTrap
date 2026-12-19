# AgentTrap Cloudflare Integration Layer

This directory contains the Cloudflare Worker API Gateway, D1 SQL schema, Durable Object coordinator, and Workers AI configuration for AgentTrap.

## Provisioned Cloudflare Resources

- **Account ID**: `c14625bbb81d7ebcf58b705ae604875a`
- **Workers Subdomain**: `agenttrap-yash.workers.dev`
- **Worker Name**: `agenttrap-gateway` (`https://agenttrap-gateway.agenttrap-yash.workers.dev`)
- **D1 Database**: `agenttrap-db` (`d8a45efb-b29e-4c48-9e9a-37ee17f8df92`, 9 tables migrated)
- **Durable Object**: `RunCoordinatorDO` (`RUN_COORDINATOR`, SQLite-backed free-tier compatible)
- **Workers AI Binding**: `AI` (`@cf/meta/llama-3.1-8b-instruct`)

## Connecting Your Python Backend

1. Host [../backend](../backend) on a public HTTPS endpoint (or expose local port `8000` with `cloudflared tunnel --url http://localhost:8000`).
2. Update `PYTHON_BACKEND_URL` in [wrangler.toml](wrangler.toml) with that HTTPS URL and redeploy (`npx wrangler deploy`), or update it in Cloudflare Dashboard → Workers & Pages → `agenttrap-gateway` → Settings → Variables and Secrets.
3. Set shared service authentication secrets:
   - In Cloudflare Worker: `npx wrangler secret put SERVICE_SECRET` (optional `GATEWAY_API_KEY` for client `X-API-Key` auth)
   - In `backend/.env`: set `CLOUDFLARE_SERVICE_SECRET` to the same secret, plus `CLOUDFLARE_D1_BRIDGE_URL=https://agenttrap-gateway.agenttrap-yash.workers.dev`.
4. To enable Workers AI explanations from the Python backend, set `CLOUDFLARE_ACCOUNT_ID=c14625bbb81d7ebcf58b705ae604875a` and `CLOUDFLARE_API_TOKEN` in `backend/.env`.
