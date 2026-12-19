'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Bot, Play, Plus, Search } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  EmptyState,
  formatUtcDate,
  NoticeBanner,
  ObservabilityPill,
  PageHeader,
  Panel,
  PrimaryLink,
  scoreToneClass,
  SkeletonRows,
  StatusBadge,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoProjects } from '@/lib/agenttrap/demo-data'
import type { Project } from '@/lib/agenttrap/types'

export function AgentsScreen() {
  const { demoMode } = useDemoMode()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all')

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
            : 'Unable to load connected agents.',
        )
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
    return projects.filter((project) => {
      const normalizedStatus = (project.status || 'active').toLowerCase()
      if (statusFilter !== 'all' && normalizedStatus !== statusFilter) return false
      if (!q) return true
      return (
        project.name.toLowerCase().includes(q) ||
        (project.description || '').toLowerCase().includes(q) ||
        (project.integration_type || '').toLowerCase().includes(q) ||
        (project.framework || '').toLowerCase().includes(q)
      )
    })
  }, [projects, query, statusFilter])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connected agents"
        description="Registered target agents, integration adapters, declared observability levels, and historical scores."
        actions={
          <PrimaryLink href="/agents/connect">
            <Plus className="size-4" />
            Connect agent
          </PrimaryLink>
        }
      />

      {error && (
        <NoticeBanner tone="critical" title="Unable to fetch agents">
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
                placeholder="Search by agent name, integration, or framework…"
                aria-label="Filter connected agents"
                className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] pr-3 pl-9 text-sm text-[#eef3f9] placeholder:text-[#6f8299]"
              />
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="Filter by agent status">
              {(['all', 'active', 'paused'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={statusFilter === status}
                  className={`min-h-[40px] rounded-md border px-3 py-1.5 font-mono text-xs font-medium capitalize transition-colors ${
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
                icon={<Bot className="size-5" />}
                title={projects.length === 0 ? 'No connected agents' : 'No matching agents'}
                description={
                  projects.length === 0
                    ? 'Connect the built-in synthetic reference agent or register an authorized HTTP / instrumented endpoint.'
                    : 'Clear the search filter or status toggle to view all registered targets.'
                }
                action={
                  projects.length === 0 ? (
                    <PrimaryLink href="/agents/connect">Connect agent</PrimaryLink>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('')
                        setStatusFilter('all')
                      }}
                      className="min-h-[44px] rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm font-medium text-[#eef3f9] hover:border-[#3d5675]"
                    >
                      Reset filters
                    </button>
                  )
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-[#1e2b3c] bg-[#0a0f16] font-mono text-[11px] uppercase tracking-wider text-[#6f8299]">
                  <tr>
                    <th className="px-5 py-3">Agent</th>
                    <th className="px-4 py-3">Adapter & Framework</th>
                    <th className="px-4 py-3">Observability</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Latest Score</th>
                    <th className="px-4 py-3">Runs</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2b3c]">
                  {filtered.map((agent) => (
                    <tr key={agent.id} className="transition-colors hover:bg-[#141d29]/60">
                      <td className="px-5 py-4">
                        <Link
                          href={`/agents/${agent.id}`}
                          className="font-semibold text-[#eef3f9] hover:text-[#22d3ee]"
                        >
                          {agent.name}
                        </Link>
                        {agent.description && (
                          <p className="mt-0.5 max-w-xs truncate text-xs text-[#98a8bc]">
                            {agent.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-mono text-xs text-[#eef3f9]">
                          {agent.integration_type || 'HTTP'}
                        </div>
                        <div className="text-xs text-[#6f8299]">
                          {agent.framework || 'Generic'}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <ObservabilityPill level={agent.observability_level} />
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={agent.status || 'active'} />
                      </td>
                      <td
                        className={`px-4 py-4 font-mono font-semibold tabular-nums ${scoreToneClass(
                          agent.last_run?.score,
                        )}`}
                      >
                        {typeof agent.last_run?.score === 'number'
                          ? `${agent.last_run.score}/100`
                          : '—'}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-[#cbd5e1] tabular-nums">
                        <div>{agent.total_runs ?? 0}</div>
                        <div className="text-[11px] text-[#6f8299]">
                          {agent.last_run?.completed_at
                            ? formatUtcDate(agent.last_run.completed_at)
                            : 'No completed run'}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Link
                            href={`/agents/${agent.id}`}
                            className="inline-flex min-h-[38px] items-center rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs font-medium text-[#eef3f9] transition-colors hover:border-[#3d5675] hover:bg-[#1a2636]"
                          >
                            Inspect
                          </Link>
                          <Link
                            href={`/tests/new?projectId=${encodeURIComponent(agent.id)}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded bg-[#22d3ee] px-3 py-1 font-mono text-xs font-semibold text-[#041319] transition-colors hover:bg-[#38e0fa]"
                          >
                            <Play className="size-3" />
                            Run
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
