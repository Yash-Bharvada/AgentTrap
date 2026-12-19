# AgentTrap Frontend Console

Next.js App Router security-evaluation console for **AgentTrap**. Connects live to the FastAPI backend or Cloudflare Worker gateway over `/api/v1/*`, and ships a built-in deterministic **Demo Data** mode when operating offline.

---

## Stack (Verified in `package.json`)

- **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19`, TypeScript `5.7.3`
- **Styling & UI:** Tailwind CSS `^4.3.3`, `@base-ui/react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `recharts`
- **Fonts:** `Geist` and `Geist Mono` (`next/font/google` in [app/layout.tsx](app/layout.tsx))
- **Package Manager:** `pnpm@12.3.4` (`node-linker=hoisted` configured in [.npmrc](.npmrc) & [pnpm-workspace.yaml](pnpm-workspace.yaml) for non-symlink drives)

---

## Routes & Architecture

| Route | Component | Purpose |
| --- | --- | --- |
| `/` | [app/page.tsx](app/page.tsx) | Redirects to `/dashboard` |
| `/dashboard` | `DashboardScreen` | KPI strip, score trajectory chart, recent runs, severity breakdown, and fleet list |
| `/agents` | `AgentsScreen` | Searchable, filterable list of connected agent targets and observability levels |
| `/agents/connect` | `ConnectForm` | Register `reference_agent`, `http`, or `instrumented_http` targets with client URL safety checks |
| `/agents/[id]` | `AgentDetailScreen` | Target metadata, connection probe, inline delete confirmation, score chart, and findings history |
| `/tests/new` | `TestConfigForm` | Configure scenario categories, intensity, Workers AI explanations, and authorized scope confirmation |
| `/tests/[id]` | `LiveRunScreen` | Active `1500ms` polling execution log showing scenarios and tool-call authorization records |
| `/tests/[id]/report` | `RunReportScreen` | Evaluation scorecard, category chart, filtered findings, AI explanation status, JSON/HTML export |
| `/reports` | `ReportsScreen` | Filterable archive of persisted evaluation reports |
| `/reports/[id]` | `ReportScreen` | Report viewer keyed by `report_id` |
| `/system-status` | `SystemStatusScreen` | Live gateway/backend `/api/v1/health` verification and polling status |

Core client libraries under `lib/agenttrap/`:
- `api.ts` — Normalized HTTP client targeting `/api/v1/*`, `assertApiUrl` client-side SSRF pre-check, `ApiError`, and `SCENARIO_MAP` scenario mapping.
- `types.ts` — TypeScript definitions aligned with the FastAPI Pydantic response schemas.
- `safe-json.ts` — Client-side credential/PII preview redaction (`safeJsonPreview`, `safeTextPreview`).
- `demo-data.ts` — Deterministic fixtures used exclusively when Demo Data mode is active.

Design tokens and system rules are documented in [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md).

---

## Configuration & Local Development

Create `frontend/.env.local` (never commit secrets into `NEXT_PUBLIC_*` variables):

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

- When `NEXT_PUBLIC_API_URL` is unset or empty, the console defaults to **Demo Data** mode.
- When `NEXT_PUBLIC_API_URL` is configured, the console defaults to **Live API** mode (with an in-memory **Demo Data** toggle in the top bar).

```bash
cd frontend
pnpm install
pnpm run dev
```

To typecheck, build, and serve the production bundle:

```bash
pnpm exec tsc --noEmit
pnpm run build
pnpm run start
```
