---
name: AgentTrap Console Design System
description: Fault-Boundary Telemetry Bench — Operate-mode interface system for AI agent evaluation, tool-authorization tracing, and deterministic scoring.
colors:
  canvas: "#080c12"
  surface: "#0e141d"
  elevated: "#141d29"
  hover: "#1a2636"
  inset: "#06090e"
  fg-primary: "#eef3f9"
  fg-muted: "#98a8bc"
  fg-subtle: "#6f8299"
  line-subtle: "#1e2b3c"
  line-strong: "#2d4057"
  accent-cyan: "#22d3ee"
  accent-cyan-hover: "#38e0fa"
  accent-cyan-ink: "#041319"
  signal-pass: "#22c55e"
  signal-warn: "#f59e0b"
  signal-critical: "#f43f5e"
typography:
  sans:
    fontFamily: "Geist, Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  mono:
    fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent-cyan}"
    textColor: "{colors.accent-cyan-ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg-primary}"
    rounded: "{rounded.md}"
---

## Overview

AgentTrap uses an Operate-mode **Fault-Boundary Telemetry Bench** visual system built for AI engineers and AppSec reviewers. Every surface emphasizes evidence inspectability, tabular precision, explicit observability limits, and fast end-to-end navigation without decorative visual clutter.

## Colors

- **Obsidian-slate surface hierarchy**: `#080c12` canvas -> `#0e141d` navigation rail and panels -> `#141d29` interactive rows and elevated controls -> `#06090e` payload/code inspection insets.
- **Single interactive accent**: `#22d3ee` cyan (`#38e0fa` hover, `#041319` ink) reserved exclusively for primary actions, active navigation highlights, and deterministic chart strokes.
- **Semantic interlock states** (always paired with Lucide icons and text labels): Emerald `#22c55e` (operational / passed / allowed), Amber `#f59e0b` (warning / suspected / Demo mode / paused), Rose `#f43f5e` (critical / high / failed / denied).

## Typography

- **UI voice**: `Geist` (`--font-geist-sans`), sentence-case page titles (`1.625rem`), section heads (`0.9375rem`), and body copy (`0.875rem` / `0.75rem`). Zero uppercase kickers above headings.
- **Telemetry & machine voice**: `Geist Mono` (`--font-geist-mono`) with `tabular-nums` applied consistently to deterministic scores, test counts, run IDs, HTTP URLs, timestamps, and tool-authorization payloads.

## Layout

- **Desktop (`>= 1024px`)**: Fixed `240px` left navigation rail (`Evaluation` and `Platform` groups + persistent data-source footer card) paired with a `56px` sticky utility header (`Demo Data` / `Live API` toggle, `Connect agent`, `Run evaluation`) and `max-w-[1280px]` workspace.
- **Tablet & Mobile (`< 1024px`)**: Slide-over accessible navigation drawer, responsive `1 -> 2 -> 4` column `MetricStrip`, and `overflow-x-auto` data tables preventing horizontal viewport overflow down to `390px`.

## Elevation & Depth

- Flat tonal layering plus crisp `1px` structural hairlines (`#1e2b3c` subtle, `#2d4057` interactive/strong). Soft drop-shadows on cards are avoided so dense tables and trace panels stay sharp.

## Shapes

- Disciplined engineering corners: `4px` (`--radius-sm`) on badges/insets, `6px` (`--radius-md`) on panels, inputs, and buttons.

## Components

Shared primitives live in `components/agenttrap/ui-primitives.tsx`:
- `PageHeader`: Title, concise operational subtitle, and action slot.
- `MetricStrip`: Connected 4-cell hairline-divided telemetry readout bar.
- `Panel`: Border-ruled container with optional header actions and flush table mode (`noPadding`).
- `StatusBadge` / `SeverityBadge` / `ObservabilityPill`: Semantic status pills combining icon + monospace label.
- `ToolCallInspector` / `CollapsibleEvidence`: Redacted JSON and authorization-decision trace viewers (`safeJsonPreview`).
- `SkeletonRows` / `EmptyState` / `NoticeBanner`: Non-blocking skeleton states and explicit scope/limitation callouts.

## Do's and Don'ts

- **Do** surface observability limitations explicitly beside HTTP/instrumented results and scores.
- **Do** maintain at least `40px–44px` interactive tap targets on nav links, filters, and primary controls.
- **Don't** mix legacy unlayered CSS utility classes with Tailwind v4 utilities, stack borders with soft drop shadows, or replace deterministic fallbacks as AI-generated output.
