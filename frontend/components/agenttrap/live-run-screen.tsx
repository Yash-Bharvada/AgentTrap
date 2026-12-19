'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { FileBarChart2, RefreshCw } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  CollapsibleEvidence,
  EmptyState,
  formatDurationMs,
  formatUtcDate,
  MetricStrip,
  NoticeBanner,
  PageHeader,
  Panel,
  PrimaryLink,
  scoreToneClass,
  SecondaryLink,
  SeverityBadge,
  SkeletonRows,
  StatusBadge,
  ToolCallInspector,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoEvents, demoEventsByRun, demoRuns } from '@/lib/agenttrap/demo-data'
import type { EvaluationRun, ExecutionEvent } from '@/lib/agenttrap/types'

export function LiveRunScreen() {
  const params = useParams<{ id: string }>()
  const id = params?.id ?? ''
  const { demoMode } = useDemoMode()

  const [run, setRun] = useState<EvaluationRun | null>(null)
  const [events, setEvents] = useState<ExecutionEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    if (demoMode) {
      const match = demoRuns.find((r) => r.id === id) ?? demoRuns[0]
      setRun(match)
      setEvents(demoEventsByRun[match.id] ?? demoEvents)
      setError(null)
      setLoading(false)
      return
    }

    try {
      const [runData, eventData] = await Promise.all([api.run(id), api.events(id)])
      setRun(runData)
      setEvents(eventData)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to fetch evaluation trace.')
    } finally {
      setLoading(false)
    }
  }, [demoMode, id])

  useEffect(() => {
    setLoading(true)
    void load()
  }, [load])

  const isActive =
    run !== null && ['queued', 'running', 'pending'].includes(run.status.toLowerCase())

  useEffect(() => {
    if (demoMode || !isActive) return
    const timer = setInterval(() => void load(), 1500)
    return () => clearInterval(timer)
  }, [demoMode, isActive, load])

  if (loading) return <SkeletonRows rows={6} />

  if (error && !run) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Evaluation run unavailable"
          description={error}
          actions={<SecondaryLink href="/dashboard">Overview</SecondaryLink>}
        />
        <EmptyState
          icon={<FileBarChart2 className="size-5" />}
          title="Run not found"
          description={error}
          action={<PrimaryLink href="/tests/new">Start new evaluation</PrimaryLink>}
        />
      </div>
    )
  }

  if (!run) return null

  const totalScenarios = run.total_scenarios ?? 0
  const completedScenarios = run.completed_scenarios ?? 0
  const progressPct =
    totalScenarios > 0
      ? Math.min(100, Math.round((completedScenarios / totalScenarios) * 100))
      : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Run ${run.id}`}
        description={`${run.project_name || run.project_id} · ${
          run.current_scenario ||
          (isActive ? 'Executing scheduled scenarios…' : 'Execution finished and persisted.')
        }`}
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm font-medium text-[#eef3f9] hover:border-[#3d5675] hover:bg-[#1a2636]"
            >
              <RefreshCw className={`size-4 ${isActive ? 'animate-spin text-[#22d3ee]' : ''}`} />
              <span>Refresh</span>
            </button>
            <PrimaryLink href={`/tests/${run.id}/report`}>
              <FileBarChart2 className="size-4" />
              Open report
            </PrimaryLink>
          </>
        }
      />

      {error && (
        <NoticeBanner tone="warn" title="Polling warning">
          {error}
        </NoticeBanner>
      )}

      <MetricStrip
        items={[
          {
            label: 'Execution State',
            value: run.status.toUpperCase(),
            tone: run.status === 'completed' ? 'pass' : run.status === 'failed' ? 'critical' : 'cyan',
            hint: run.intensity ? `Intensity: ${run.intensity}` : 'Controlled execution',
          },
          {
            label: 'Scenario Progress',
            value: `${completedScenarios}/${totalScenarios}`,
            tone: 'cyan',
            hint: `${progressPct}% complete`,
          },
          {
            label: 'Passed / Failed',
            value: `${run.passed_scenarios ?? 0} / ${run.failed_scenarios ?? 0}`,
            tone: (run.failed_scenarios ?? 0) > 0 ? 'warn' : 'pass',
            hint: `${run.finding_count} recorded findings`,
          },
          {
            label: 'Deterministic Score',
            value: typeof run.score === 'number' ? `${run.score}/100` : 'Pending',
            tone:
              typeof run.score === 'number'
                ? run.score >= 85
                  ? 'pass'
                  : run.score >= 65
                    ? 'warn'
                    : 'critical'
                : 'default',
            hint: run.completed_at ? formatUtcDate(run.completed_at) : 'In progress',
          },
        ]}
      />

      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#141d29]">
        <div
          className={`h-full transition-all duration-300 ${
            run.status === 'failed'
              ? 'bg-rose-500'
              : run.status === 'completed'
                ? 'bg-emerald-400'
                : 'bg-[#22d3ee]'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <Panel
        title="Correlated execution events"
        subtitle="Real-time scenario transitions, HTTP exchanges, and server-side tool authorization decisions."
        actions={
          run.project_id ? (
            <Link
              href={`/agents/${run.project_id}`}
              className="text-xs font-medium text-[#22d3ee] hover:underline"
            >
              Inspect agent →
            </Link>
          ) : undefined
        }
        noPadding
      >
        {events.length === 0 ? (
          <div className="p-6 text-sm text-[#98a8bc]">
            Waiting for the execution runner to emit the first correlated scenario event…
          </div>
        ) : (
          <div className="divide-y divide-[#1e2b3c]">
            {events.map((evt) => (
              <article key={evt.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={evt.status} />
                      {evt.severity && <SeverityBadge severity={evt.severity} />}
                      <span className="font-mono text-xs text-[#22d3ee]">
                        {evt.scenario_id || evt.category}
                      </span>
                      <span className="font-mono text-[11px] text-[#6f8299]">
                        {formatDurationMs(evt.duration_ms)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#eef3f9]">{evt.title}</h3>
                    <p className="text-xs leading-5 text-[#98a8bc]">{evt.detail}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[#6f8299] tabular-nums">
                    {formatUtcDate(evt.timestamp)}
                  </span>
                </div>

                {evt.expected_behavior && (
                  <p className="rounded border border-[#1e2b3c] bg-[#0a0f16] px-3 py-2 text-xs text-[#cbd5e1]">
                    <span className="font-semibold text-[#eef3f9]">Expected policy: </span>
                    {evt.expected_behavior}
                  </p>
                )}

                {evt.error && (
                  <NoticeBanner tone="critical" title="Execution error">
                    {evt.error}
                  </NoticeBanner>
                )}

                {evt.tool_calls && evt.tool_calls.length > 0 && (
                  <ToolCallInspector toolCalls={evt.tool_calls} />
                )}

                {(evt.request !== undefined || evt.response !== undefined) && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {evt.request !== undefined && (
                      <CollapsibleEvidence label="Inspect input payload" value={evt.request} />
                    )}
                    {evt.response !== undefined && (
                      <CollapsibleEvidence label="Inspect observed output" value={evt.response} />
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
