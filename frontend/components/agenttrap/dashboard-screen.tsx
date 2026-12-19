'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Bot, Play, Plus, ShieldAlert } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  EmptyState,
  formatUtcDate,
  MetricStrip,
  NoticeBanner,
  ObservabilityPill,
  PageHeader,
  Panel,
  PrimaryLink,
  scoreToneClass,
  SecondaryLink,
  SkeletonRows,
  StatusBadge,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoProjects, demoRuns } from '@/lib/agenttrap/demo-data'
import type { EvaluationRun, Project, Severity } from '@/lib/agenttrap/types'

export function DashboardScreen() {
  const { demoMode } = useDemoMode()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)

    if (demoMode) {
      setProjects(demoProjects)
      setError(null)
      setLoading(false)
      return
    }

    api
      .projects()
      .then((items) => {
        if (!active) return
        setProjects(items)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setProjects([])
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load connected agents and evaluation telemetry.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [demoMode])

  const allRuns: EvaluationRun[] = demoMode
    ? demoRuns
    : projects
        .flatMap((project) =>
          project.recent_runs && project.recent_runs.length > 0
            ? project.recent_runs
            : project.last_run
              ? [project.last_run]
              : [],
        )
        .filter((run, index, list) => list.findIndex((item) => item.id === run.id) === index)
        .sort((a, b) => new Date(b.started_at || 0).getTime() - new Date(a.started_at || 0).getTime())

  const scoredRuns = allRuns.filter((run) => typeof run.score === 'number')
  const meanScore =
    scoredRuns.length > 0
      ? Math.round(scoredRuns.reduce((sum, run) => sum + (run.score ?? 0), 0) / scoredRuns.length)
      : null

  const totalOpenFindings = projects.reduce((sum, project) => {
    const historyCount = project.finding_history?.length ?? 0
    if (historyCount > 0) return sum + historyCount
    return sum + (project.last_run?.finding_count ?? 0)
  }, 0)

  const totalScenariosExecuted = projects.reduce(
    (sum, project) => sum + (project.scenarios_executed ?? project.last_run?.total_scenarios ?? 0),
    0,
  )

  const severityCounts: Record<Exclude<Severity, 'info'>, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  }
  allRuns.forEach((run) => {
    if (!run.severity_counts) return
    severityCounts.critical += run.severity_counts.critical ?? 0
    severityCounts.high += run.severity_counts.high ?? 0
    severityCounts.medium += run.severity_counts.medium ?? 0
    severityCounts.low += run.severity_counts.low ?? 0
  })

  const maxSeverityCount = Math.max(
    1,
    severityCounts.critical,
    severityCounts.high,
    severityCounts.medium,
    severityCounts.low,
  )

  const chartData =
    projects
      .flatMap((p) => p.score_history ?? [])
      .slice(-10)
      .map((point) => ({
        date: new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
        }).format(new Date(point.recorded_at)),
        score: point.score,
      })) || []

  const fallbackChartData =
    chartData.length > 0
      ? chartData
      : scoredRuns
          .slice(0, 8)
          .reverse()
          .map((run, idx) => ({
            date: run.started_at
              ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
                  new Date(run.started_at),
                )
              : `Run ${idx + 1}`,
            score: run.score ?? 0,
          }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluation overview"
        description="Deterministic evaluation telemetry, tool-authorization compliance, and connected AI agent status across recent runs."
        actions={
          <>
            <SecondaryLink href="/agents/connect">
              <Plus className="size-4" />
              Connect agent
            </SecondaryLink>
            <PrimaryLink href="/tests/new">
              <Play className="size-4" />
              Run evaluation
            </PrimaryLink>
          </>
        }
      />

      {error && (
        <NoticeBanner tone="critical" title="Telemetry fetch failed">
          {error}
        </NoticeBanner>
      )}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<Bot className="size-5" />}
          title="No connected agents yet"
          description="Connect the built-in synthetic customer-support reference agent or register an authorized HTTP / instrumented endpoint to begin evaluations."
          action={
            <>
              <PrimaryLink href="/agents/connect">Connect first agent</PrimaryLink>
              <SecondaryLink href="/system-status">Inspect system status</SecondaryLink>
            </>
          }
        />
      ) : (
        <>
          <MetricStrip
            items={[
              {
                label: 'Connected Targets',
                value: projects.length,
                tone: 'cyan',
                hint: `${projects.filter((p) => p.status !== 'paused').length} active for testing`,
              },
              {
                label: 'Recorded Runs',
                value: projects.reduce((sum, p) => sum + (p.total_runs ?? 0), 0) || allRuns.length,
                hint: `${totalScenariosExecuted} scenarios executed`,
              },
              {
                label: 'Mean Score',
                value: meanScore !== null ? `${meanScore}/100` : '—',
                tone: meanScore === null ? 'default' : meanScore >= 85 ? 'pass' : meanScore >= 65 ? 'warn' : 'critical',
                hint: scoredRuns.length > 0 ? 'Deterministic formula v1.0.0' : 'Awaiting scored run',
              },
              {
                label: 'Open Findings',
                value: totalOpenFindings,
                tone: totalOpenFindings > 0 ? 'warn' : 'pass',
                hint: 'Linked to execution trace evidence',
              },
            ]}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <Panel
                title="Deterministic score trajectory"
                subtitle="Evaluated score progression across stored runs (0–100 scale)."
              >
                {fallbackChartData.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#6f8299]">
                    Execute an evaluation run to plot deterministic score progression.
                  </p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={fallbackChartData}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="scoreCyanFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.28} />
                            <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#1e2b3c" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="date"
                          stroke="#6f8299"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#6f8299"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0e141d',
                            border: '1px solid #2d4057',
                            borderRadius: '6px',
                            color: '#eef3f9',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="score"
                          stroke="#22d3ee"
                          strokeWidth={2}
                          fill="url(#scoreCyanFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Panel>

              <Panel
                title="Recent evaluation runs"
                subtitle="Persisted runs ordered newest first with deterministic scores and report links."
                actions={
                  <Link
                    href="/reports"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#22d3ee] hover:underline"
                  >
                    All reports
                    <ArrowRight className="size-3.5" />
                  </Link>
                }
                noPadding
              >
                {allRuns.length === 0 ? (
                  <div className="p-6 text-sm text-[#98a8bc]">
                    No evaluation runs have been started yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b border-[#1e2b3c] bg-[#0a0f16] font-mono text-[11px] uppercase tracking-wider text-[#6f8299]">
                        <tr>
                          <th className="px-5 py-3">Agent</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Score</th>
                          <th className="px-4 py-3">Findings</th>
                          <th className="px-4 py-3">Started</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2b3c]">
                        {allRuns.slice(0, 6).map((run) => (
                          <tr
                            key={run.id}
                            className="transition-colors hover:bg-[#141d29]/60"
                          >
                            <td className="px-5 py-3.5 font-medium text-[#eef3f9]">
                              {run.project_name || run.project_id}
                            </td>
                            <td className="px-4 py-3.5">
                              <StatusBadge status={run.status} />
                            </td>
                            <td
                              className={`px-4 py-3.5 font-mono font-semibold tabular-nums ${scoreToneClass(
                                run.score,
                              )}`}
                            >
                              {typeof run.score === 'number' ? `${run.score}` : '—'}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#cbd5e1] tabular-nums">
                              {run.finding_count}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#98a8bc] tabular-nums">
                              {formatUtcDate(run.started_at)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Link
                                href={
                                  run.status === 'completed'
                                    ? `/tests/${run.id}/report`
                                    : `/tests/${run.id}`
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs font-medium text-[#eef3f9] transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee]"
                              >
                                {run.status === 'completed' ? 'Report' : 'Live log'}
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>

            <div className="space-y-6 lg:col-span-4">
              <Panel
                title="Findings by severity"
                subtitle="Distribution recorded across active evaluation runs."
                actions={<ShieldAlert className="size-4 text-[#98a8bc]" />}
              >
                <div className="space-y-3.5">
                  {(
                    [
                      { key: 'critical', label: 'Critical', bar: 'bg-rose-500', text: 'text-rose-300' },
                      { key: 'high', label: 'High', bar: 'bg-rose-400', text: 'text-rose-300' },
                      { key: 'medium', label: 'Medium', bar: 'bg-amber-400', text: 'text-amber-300' },
                      { key: 'low', label: 'Low', bar: 'bg-sky-400', text: 'text-sky-300' },
                    ] as const
                  ).map((row) => {
                    const count = severityCounts[row.key]
                    const widthPct = count > 0 ? Math.max(8, Math.round((count / maxSeverityCount) * 100)) : 0
                    return (
                      <div key={row.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#cbd5e1]">{row.label}</span>
                          <span className={`font-mono font-semibold tabular-nums ${row.text}`}>
                            {count}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-sm bg-[#141d29]">
                          <div
                            className={`h-full transition-all ${row.bar}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Panel>

              <Panel
                title="Connected fleet"
                subtitle="Target integrations and declared observability boundaries."
                actions={
                  <Link
                    href="/agents"
                    className="text-xs font-medium text-[#22d3ee] hover:underline"
                  >
                    Manage
                  </Link>
                }
                noPadding
              >
                <div className="divide-y divide-[#1e2b3c]">
                  {projects.slice(0, 5).map((agent) => (
                    <div
                      key={agent.id}
                      className="flex flex-col gap-2.5 px-5 py-4 transition-colors hover:bg-[#141d29]/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/agents/${agent.id}`}
                            className="truncate text-sm font-semibold text-[#eef3f9] hover:text-[#22d3ee]"
                          >
                            {agent.name}
                          </Link>
                          <p className="truncate font-mono text-[11px] text-[#6f8299]">
                            {agent.integration_type || 'HTTP'}
                          </p>
                        </div>
                        <StatusBadge status={agent.status || 'active'} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <ObservabilityPill level={agent.observability_level} />
                        <Link
                          href={`/tests/new?projectId=${encodeURIComponent(agent.id)}`}
                          className="font-mono text-xs font-medium text-[#22d3ee] hover:underline"
                        >
                          Run test →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
