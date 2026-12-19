# AgentTrap

AgentTrap is a frontend security-evaluation console for AI agents. It provides a labeled, deterministic demo experience and a separate live mode that reads and writes through a FastAPI backend. It does not include an evaluation engine or synthesize live findings.

## Configure the API

Set `NEXT_PUBLIC_API_URL` in the Vercel project Vars (Development and Preview), then restart the preview if needed. It should be the API origin/base path, for example `https://api.example.com`; the frontend appends the endpoint paths below. Configure the backend CORS allowlist for the exact frontend origin. The API URL is public browser configuration, not a credential. Never put a secret in a `NEXT_PUBLIC_` variable.

The frontend uses these JSON contracts (IDs are URL-safe strings):

- `GET /api/v1/health`
- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/{project_id}`
- `DELETE /api/v1/projects/{project_id}`
- `POST /api/v1/projects/{project_id}/test-connection`
- `POST /api/v1/projects/{project_id}/test-runs`
- `GET /api/v1/test-runs/{run_id}`
- `GET /api/v1/test-runs/{run_id}/events` (polled only while a run is queued or running)
- `GET /api/v1/test-runs/{run_id}/report`
- `GET /api/v1/reports/{report_id}`

These paths match the provided FastAPI endpoint list exactly. The prompt did not include FastAPI response models or an OpenAPI document. `lib/agenttrap/types.ts` therefore currently describes the frontend fields it needs, not a verified copy of your backend schemas; check those fields against your service before switching Live API on. The UI does not try alternate endpoints or parse unknown response envelopes. Live dashboard details are shown only when returned by the API (for example, `last_run`). The UI confirmation is sent as `authorized: true`; the backend must still authorize every request independently.

## Data modes

The app starts in **Demo data** mode. Demo content is deterministic and visibly marked throughout; no endpoint request is made in that mode. Use the mode switch in the top bar to enter Live API mode. Live mode does not reuse demo fixtures when a request fails; it shows the API error or an honest empty state instead. Switching modes is in-memory and is not persisted across a reload.

## Security requirements for the backend

The confirmation checkbox in the UI is a scope reminder, not an authorization boundary. The FastAPI service must authenticate callers and authorize each read and mutation for the requested project/run on the server. It must validate request fields and enforce category/duration limits independently. Before the service connects to a registered endpoint, enforce an explicit hostname allowlist, resolve and reject loopback/private/link-local and cloud-metadata addresses, re-check DNS and redirects, and apply outbound timeouts and response-size limits to mitigate SSRF. Use isolated staging agents and synthetic data; never pass production credentials into an evaluation. Treat model output and event text as untrusted content.

## UI architecture and design system

- `components/agenttrap/app-shell.tsx` provides global navigation, the persistent Demo Data indicator, and the in-memory mode toggle.
- `components/agenttrap/*-screen.tsx` contains dashboard, agent, connection, run, report, and API-status views.
- `lib/agenttrap/api.ts` is the centralized HTTP client; `types.ts` holds the frontend-facing TypeScript shapes; `demo-data.ts` contains deterministic fixtures used only in demo mode; `safe-json.ts` redacts common credentials and personal identifiers in evidence previews.
- `app/globals.css` defines semantic theme tokens and responsive component styles. The palette uses deep navy, raised charcoal, neutral foreground, cyan, and violet; opacity variants are derived from those roles. Geist and Geist Mono are the only font families.
- The UI uses Recharts for score history, SWR for API reads/polling, React Hook Form + Zod for client-side validation, Lucide icons, and the project-owned shadcn Button primitive.
- Responsive breakpoints are 1200px, 980px, 720px, and 390px. Tables scroll within their own frame on narrow screens; content does not widen the viewport.

A UIZZE catalogue search for security monitoring and alert-operations interfaces surfaced Northbeams Monitor, Arcivéo Security Monitor, and OpsiMate as structural references. The transferable choices were a status-first overview, a timestamped activity feed, and compact evidence-oriented rows; their brands, copy, and exact layouts are not used.

## Local development

```bash
pnpm install
pnpm run dev
```

For production validation, run `pnpm run build`. Configure `NEXT_PUBLIC_API_URL` through the deployment environment rather than committing a local `.env` file. No API URL or backend schema was available during this build, so Live API mode and response-shape compatibility still require verification against your FastAPI service.

## Stack

Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Recharts, SWR, React Hook Form, and Zod.
