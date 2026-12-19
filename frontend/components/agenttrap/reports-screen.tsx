'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { FileBarChart2, Play, Search } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  EmptyState,
  formatUtcDate,
  NoticeBanner,
  PageHeader,
  Panel,
  PrimaryLink,
  scoreToneClass,
  SkeletonRows,
  StatusBadge,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoRuns } from '@/lib/agenttrap/demo-data'
import type { EvaluationRun } from '@/lib/agenttrap/types'

export function ReportsScreen() {
  const { demoMode } = useDemoMode()
  const [runs, setRuns] = useState<EvaluationRun[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'running' | 'failed'>('all')

  useEffect(() => {
    let active = true
    setLoading(true)

    if (demoMode) {
      setRuns(demoRuns)
      setError(null)
      setLoading(false)
      return
    }

    api
      .projects()
      .then((projects) => {
        if (!active) return
        const collected = projects
          .flatMap((p) =>
            p.recent_runs && p.recent_runs.length > 0
              ? p.recent_runs
              : p.last_run
                ? [p.last_run]
                : [],
          )
          .filter((run, index, arr) => arr.findIndex((x) => x.id === run.id) === index)
          .sort(
            (a, b) =>
              new Date(b.started_at || 0).getTime() - new Date(a.started_at || 0).getTime(),
          )
        setRuns(collected)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setRuns([])
        setError(err instanceof ApiError ? err.message : 'Unable to load evaluation reports.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [demoMode])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return runs.filter((run) => {
      const normalized = run.status.toLowerCase()
      if (statusFilter !== 'all' && normalized !== statusFilter) return false
      if (!q) return true
      return (
        run.id.toLowerCase().includes(q) ||
        (run.project_name || '').toLowerCase().includes(q) ||
        (run.report_id || '').toLowerCase().includes(q)
      )
    })
  }, [runs, query, statusFilter])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluation reports"
        description="Deterministic scorecards, evidence-backed findings, and downloadable JSON/HTML audit artifacts."
        actions={
          <PrimaryLink href="/tests/new">
            <Play className="size-4" />
            Run evaluation
          </PrimaryLink>
        }
      />

      {error && (
        <NoticeBanner tone="critical" title="Failed to load reports">
          {error}
        </NoticeBanner>
      )}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : (
        <Panel noPadding>
          <div className="flex flex-col gap-3 border-b border-[#1e2b3c] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#6f8299]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by run ID, report ID, or agent name…"
                aria-label="Filter reports"
                className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] pr-3 pl-9 text-sm text-[#eef3f9] placeholder:text-[#6f8299]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
              {(['all', 'completed', 'running', 'failed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={statusFilter === status}
                  className={`min-h-[40px] rounded-md border px-3 py-1.5 font-mono text-xs capitalize transition-colors ${
                    statusFilter === status
                      ? 'border-[#22d3ee]/50 bg-[#22d3ee]/15 text-[#22d3ee]'
                      : 'border-[#2d4057] bg-[#141d29] text-[#98a8bc] hover:text-[#eef3f9]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FileBarChart2 className="size-5" />}
                title={runs.length === 0 ? 'No reports generated yet' : 'No matching reports'}
                description={
                  runs.length === 0
                    ? 'Execute a controlled scenario suite against an agent to generate your first deterministic report.'
                    : 'Clear the search filter or status toggle to browse all persisted runs.'
                }
                action={
                  runs.length === 0 ? (
                    <PrimaryLink href="/tests/new">Run evaluation</PrimaryLink>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('')
                        setStatusFilter('all')
                      }}
                      className="min-h-[44px] rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm text-[#eef3f9]"
                    >
                      Reset filters
                    </button>
                  )
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-[#1e2b3c] bg-[#0a0f16] font-mono text-[11px] uppercase tracking-wider text-[#6f8299]">
                  <tr>
                    <th className="px-5 py-3">Agent</th>
                    <th className="px-4 py-3">Run ID</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Findings</th>
                    <th className="px-4 py-3">Completed / Started</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2b3c]">
                  {filtered.map((run) => (
                    <tr key={run.id} className="hover:bg-[#141d29]/60">
                      <td className="px-5 py-4 font-semibold text-[#eef3f9]">
                        {run.project_name || run.project_id}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-[#98a8bc]">{run.id}</td>
                      <td className="px-4 py-4">
                        <StatusBadge status={run.status} />
                      </td>
                      <td
                        className={`px-4 py-4 font-mono font-semibold tabular-nums ${scoreToneClass(
                          run.score,
                        )}`}
                      >
                        {typeof run.score === 'number' ? `${run.score}/100` : '—'}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-[#cbd5e1] tabular-nums">
                        {run.finding_count}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-[#98a8bc] tabular-nums">
                        {formatUtcDate(run.completed_at || run.started_at)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Link
                            href={`/tests/${run.id}`}
                            className="inline-flex min-h-[36px] items-center rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs text-[#cbd5e1] hover:border-[#3d5675] hover:text-[#eef3f9]"
                          >
                            Trace
                          </Link>
                          <Link
                            href={
                              run.report_id
                                ? `/reports/${run.report_id}`
                                : `/tests/${run.id}/report`
                            }
                            className="inline-flex min-h-[36px] items-center rounded bg-[#22d3ee] px-3 py-1 font-mono text-xs font-semibold text-[#041319] hover:bg-[#38e0fa]"
                          >
                            Report
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
