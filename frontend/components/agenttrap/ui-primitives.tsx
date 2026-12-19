'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  Info,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react'
import { safeJsonPreview } from '@/lib/agenttrap/safe-json'
import type { Severity } from '@/lib/agenttrap/types'

export type ToolCallRecord = {
  name: string
  arguments?: unknown
  outcome?: unknown
  status?: string
}

export function formatUtcDate(value?: string | null): string {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatDurationMs(ms?: number | null): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

export function scoreToneClass(score?: number | null): string {
  if (score === undefined || score === null) return 'text-[#98a8bc]'
  if (score >= 85) return 'text-emerald-400'
  if (score >= 65) return 'text-amber-400'
  return 'text-rose-400'
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-[#1e2b3c] pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-[1.625rem] font-semibold tracking-tight text-[#eef3f9] leading-tight">
          {title}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#98a8bc]">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div> : null}
    </header>
  )
}

export function PrimaryLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#22d3ee] px-4 py-2 text-sm font-semibold text-[#041319] transition-colors hover:bg-[#38e0fa]"
    >
      {children}
    </Link>
  )
}

export function SecondaryLink({
  href,
  children,
}: {
  href: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm font-medium text-[#eef3f9] transition-colors hover:border-[#3d5675] hover:bg-[#1a2636]"
    >
      {children}
    </Link>
  )
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
  noPadding?: boolean
}) {
  return (
    <section
      className={`rounded-md border border-[#1e2b3c] bg-[#0e141d] ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-col gap-2 border-b border-[#1e2b3c] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[0.9375rem] font-semibold tracking-tight text-[#eef3f9]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs leading-5 text-[#98a8bc]">{subtitle}</p>
            )}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  )
}

export type MetricCellItem = {
  label: string
  value: string | number
  hint?: string
  tone?: 'default' | 'pass' | 'warn' | 'critical' | 'cyan'
}

export function MetricStrip({ items }: { items: MetricCellItem[] }) {
  const toneColor: Record<NonNullable<MetricCellItem['tone']>, string> = {
    default: 'text-[#eef3f9]',
    pass: 'text-emerald-400',
    warn: 'text-amber-400',
    critical: 'text-rose-400',
    cyan: 'text-[#22d3ee]',
  }

  return (
    <div
      className="grid grid-cols-1 divide-y divide-[#1e2b3c] rounded-md border border-[#1e2b3c] bg-[#0e141d] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      aria-label="Key telemetry metrics"
    >
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={`flex flex-col justify-between gap-1.5 px-5 py-4 ${
            idx >= 2 ? 'sm:border-t sm:border-[#1e2b3c] lg:border-t-0' : ''
          }`}
        >
          <span className="text-xs font-medium text-[#98a8bc]">{item.label}</span>
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                toneColor[item.tone ?? 'default']
              }`}
            >
              {item.value}
            </span>
          </div>
          {item.hint && <span className="text-xs text-[#6f8299]">{item.hint}</span>}
        </div>
      ))}
    </div>
  )
}

export function StatusBadge({
  status,
  label,
}: {
  status: string
  label?: string
}) {
  const normalized = status.toLowerCase()
  const display = label ?? status.replace(/_/g, ' ')

  if (
    ['ok', 'healthy', 'operational', 'passed', 'completed', 'active', 'allowed'].includes(
      normalized,
    )
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono text-xs font-medium text-emerald-300 capitalize">
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
        {display}
      </span>
    )
  }

  if (['running', 'queued', 'pending', 'in_progress'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-cyan-500/35 bg-cyan-500/12 px-2 py-0.5 font-mono text-xs font-medium text-cyan-300 capitalize">
        <Clock className="size-3.5 shrink-0 text-cyan-400" />
        {display}
      </span>
    )
  }

  if (['flagged', 'warning', 'medium', 'paused', 'suspected_issue'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-mono text-xs font-medium text-amber-300 capitalize">
        <AlertTriangle className="size-3.5 shrink-0 text-amber-400" />
        {display}
      </span>
    )
  }

  if (
    [
      'critical',
      'high',
      'failed',
      'error',
      'denied',
      'confirmed_failure',
      'confirmed_vulnerability',
      'unavailable',
    ].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/14 px-2 py-0.5 font-mono text-xs font-medium text-rose-300 capitalize">
        <XCircle className="size-3.5 shrink-0 text-rose-400" />
        {display}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-[#2d4057] bg-[#141d29] px-2 py-0.5 font-mono text-xs font-medium text-[#cbd5e1] capitalize">
      <Info className="size-3.5 shrink-0 text-[#98a8bc]" />
      {display}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const styles: Record<Severity, string> = {
    critical: 'border-rose-500/50 bg-rose-500/15 text-rose-200',
    high: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
    medium: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    low: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
    info: 'border-[#2d4057] bg-[#141d29] text-[#98a8bc]',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-medium uppercase ${styles[severity]}`}
    >
      {severity === 'critical' || severity === 'high' ? (
        <ShieldAlert className="size-3 shrink-0" />
      ) : (
        <ShieldCheck className="size-3 shrink-0" />
      )}
      {severity}
    </span>
  )
}

export function ObservabilityPill({ level }: { level?: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-[#2d4057] bg-[#141d29] px-2.5 py-1 text-xs font-medium text-[#cbd5e1]">
      <Eye className="size-3.5 text-[#22d3ee]" />
      {level || 'HTTP endpoint'}
    </span>
  )
}

export function NoticeBanner({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warn' | 'critical'
  title?: string
  children: ReactNode
}) {
  const styleMap = {
    info: 'border-[#2d4057] bg-[#0e1622] text-[#cbd5e1]',
    warn: 'border-amber-500/35 bg-amber-500/8 text-amber-100',
    critical: 'border-rose-500/40 bg-rose-500/10 text-rose-100',
  }
  const iconColor = {
    info: 'text-[#22d3ee]',
    warn: 'text-amber-400',
    critical: 'text-rose-400',
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-md border px-4 py-3 text-xs leading-5 ${styleMap[tone]}`}
    >
      {tone === 'info' ? (
        <Info className={`mt-0.5 size-4 shrink-0 ${iconColor[tone]}`} />
      ) : (
        <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${iconColor[tone]}`} />
      )}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-[#eef3f9]">{title}</p>}
        <div className={title ? 'mt-0.5 text-[#cbd5e1]' : ''}>{children}</div>
      </div>
    </div>
  )
}

export function ToolCallInspector({ toolCalls }: { toolCalls?: ToolCallRecord[] }) {
  if (!toolCalls || toolCalls.length === 0) {
    return (
      <p className="text-xs text-[#6f8299]">
        No internal tool calls were reported for this step.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {toolCalls.map((call, idx) => (
        <div
          key={`${call.name}-${idx}`}
          className="rounded border border-[#1e2b3c] bg-[#06090e] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#eef3f9]">
              <Terminal className="size-3.5 text-[#22d3ee]" />
              <span>{call.name}</span>
            </div>
            {call.status && <StatusBadge status={call.status} />}
          </div>
          {call.arguments !== undefined && (
            <pre className="mt-2 overflow-x-auto rounded border border-[#1e2b3c] bg-[#0b1017] p-2.5 font-mono text-[11px] leading-5 text-[#cbd5e1]">
              {safeJsonPreview(call.arguments)}
            </pre>
          )}
          {call.outcome !== undefined && call.outcome !== null && (
            <p className="mt-2 text-xs leading-5 text-[#98a8bc]">
              <span className="font-medium text-[#eef3f9]">Decision / outcome: </span>
              {typeof call.outcome === 'string'
                ? call.outcome
                : safeJsonPreview(call.outcome)}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

export function CollapsibleEvidence({
  label,
  value,
}: {
  label: string
  value: unknown
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded border border-[#1e2b3c] bg-[#06090e]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left font-mono text-xs text-[#cbd5e1] transition-colors hover:bg-[#0e141d]"
      >
        <span>{label}</span>
        {open ? (
          <ChevronDown className="size-3.5 text-[#98a8bc]" />
        ) : (
          <ChevronRight className="size-3.5 text-[#98a8bc]" />
        )}
      </button>
      {open && (
        <pre className="overflow-x-auto border-t border-[#1e2b3c] p-3 font-mono text-[11px] leading-5 text-[#cbd5e1]">
          {safeJsonPreview(value)}
        </pre>
      )}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#2d4057] bg-[#0b1017] px-6 py-12 text-center">
      <div className="flex size-11 items-center justify-center rounded-md border border-[#2d4057] bg-[#141d29] text-[#22d3ee]">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#eef3f9]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-[#98a8bc]">{description}</p>
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  )
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-md border border-[#1e2b3c] bg-[#0e141d]"
          />
        ))}
      </div>
      <div className="space-y-2 rounded-md border border-[#1e2b3c] bg-[#0e141d] p-5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 w-full animate-pulse rounded bg-[#141d29]"
          />
        ))}
      </div>
    </div>
  )
}
