# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary daily operators**: AI engineers and AppSec reviewers integrating HTTP endpoints or instrumented agents to run controlled functional, prompt-injection, tool-integrity, data-protection, and reliability evaluations before shipping.
- **Evaluators & stakeholders**: Hackathon reviewers and decision-makers inspecting deterministic scores, tool-call authorization evidence, and interactive reference-agent evaluations live (or offline via Demo Mode).

## Product Purpose

AgentTrap is an AI Agent Testing, Security, and Evaluation Platform. Developers connect real HTTP endpoints, instrumented SDK agents, or the built-in synthetic customer-support reference agent, execute versioned adversarial and functional scenario suites, capture real execution traces and tool-authorization decisions, compute deterministic category and overall scores, and generate evidence-backed JSON/HTML reports with optional Cloudflare Workers AI explanations.

## Positioning

Unlike prompt-guessing wrappers or LLM-as-a-judge dashboards that invent scores, AgentTrap ties every finding directly to persisted execution evidence, enforces tool-level permissions independently of natural-language model claims, scores deterministically using versioned formulas (`1.0.0`), and explicitly communicates observability limits rather than inferring hidden state.

## Operating Context

- Full multi-route Next.js web console: `/` -> `/dashboard`, `/agents`, `/agents/connect`, `/agents/[id]`, `/tests/new`, `/tests/[id]`, `/tests/[id]/report`, `/reports`, `/reports/[id]`, and `/system-status`.
- Connects live to the Cloudflare Workers gateway (`https://agenttrap-gateway.agenttrap-yash.workers.dev`) / FastAPI backend via `/api/v1/*`, or switches seamlessly to Demo Mode with deterministic fixture data when offline.
- Runs alongside the synthetic customer-support reference agent (synthetic customers, orders, support docs, and permission-checked mock refund execution).

## Capabilities and Constraints

- Preserve all existing console routes (`/dashboard`, `/agents`, `/agents/connect`, `/agents/[id]`, `/tests/new`, `/tests/[id]`, `/tests/[id]/report`, `/reports`, `/reports/[id]`, `/system-status`) and the exact `/api/v1/*` client contract.
- Preserve Demo Mode toggle alongside Live API execution, health polling, live test-run polling (`1500ms`), and JSON/HTML report downloads.
- Explicitly represent observability levels (`HTTP endpoint`, `Instrumented`, `Full reference-agent instrumentation`) and `ai_explanation_status` without relabeling deterministic fallbacks as AI-generated.
- Enforce client-side URL safety checks (`assertApiUrl`), evidence redaction (`safeJsonPreview` / `safeTextPreview`), and zero fabricated findings or scores.
- Synthetic customer data and mock operations only; no paid services required.

## Brand Commitments

- Product name: **AgentTrap**
- Voice: Precise, verifiable, telemetry-grounded, and understated—built for technical trust under security review.

## Evidence on Hand

- Live backend (`d:\AgentTrap\backend`) with 22 versioned scenarios (`1.0.0`), deterministic scoring (`1.0.0`), reference customer-support agent, and passing pytest suite (`43 passed`).
- Deployed Cloudflare Workers gateway, D1 database, Durable Object coordinator, and Workers AI binding (`d:\AgentTrap\cloudflare`).
- Working Demo Mode fixture set (`d:\AgentTrap\frontend\lib\agenttrap\demo-data.ts`) and `/api/v1/*` client (`d:\AgentTrap\frontend\lib\agenttrap\api.ts`).

## Product Principles

1. **Evidence before summary**: Every score, severity badge, and finding links back to actual scenario inputs, tool arguments, authorization decisions, and execution traces.
2. **Honest observability boundaries**: Never present black-box HTTP testing as full internal instrumentation; surface limits clearly beside results.
3. **Deterministic clarity**: Make status, failure modes, and score math immediately inspectable without decorative ambiguity.
4. **Operational speed across workflows**: Engineers and live evaluators should move cleanly from connecting an agent -> testing connection -> running scenarios -> inspecting events -> exporting reports on any viewport.

## Accessibility & Inclusion

- Semantic landmarks, keyboard navigation with visible focus rings, WCAG AA contrast, 44px touch targets on interactive controls, and `prefers-reduced-motion` support across desktop and mobile viewports (`1200px`, `980px`, `720px`, `390px`).
