'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Play, PlugZap, Trash2 } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { useToast } from '@/components/agenttrap/toast-provider'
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
  SeverityBadge,
  SkeletonRows,
  StatusBadge,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoProjects } from '@/lib/agenttrap/demo-data'
import type { Project } from '@/lib/agenttrap/types'

export function AgentDetailScreen({ id: propId }: { id?: string } = {}) {
  const params = useParams<{ id: string }>()
  const id = propId ?? params?.id ?? ''
  const router = useRouter()
  const { demoMode } = useDemoMode()
  const { notify } = useToast()

  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [testingConn, setTestingConn] = useState(false)
  const [connResult, setConnResult] = useState<{ ok: boolean; detail: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    if (demoMode) {
      const match = demoProjects.find((p) => p.id === id) ?? null
      setProject(match)
      setError(match ? null : 'Demo fixture agent was not found.')
      setLoading(false)
      return
    }
    try {
      const data = await api.project(id)
      setProject(data)
      setError(null)
    } catch (err) {
      setProject(null)
      setError(err instanceof ApiError ? err.message : 'Unable to inspect agent details.')
    } finally {
      setLoading(false)
    }
  }, [demoMode, id])

  useEffect(() => {
    void load()
  }, [load])

  async function handleTestConnection() {
    if (!project) return
    if (demoMode) {
      setConnResult({
        ok: true,
        detail: 'Demo fixture verified locally. Switch to Live API to probe a real target.',
      })
      notify('success', 'Demo connection check passed.')
      return
    }

    setTestingConn(true)
    setConnResult(null)
    try {
      const raw = (await api.testConnection(project.id)) as Record<string, unknown>
      const reachable = raw?.reachable !== false && raw?.ok !== false
      const detail =
        (typeof raw?.message === 'string' && raw.message) ||
        (typeof raw?.detail === 'string' && raw.detail) ||
        (reachable ? 'Target endpoint responded cleanly.' : 'Connection check failed.')
      setConnResult({ ok: reachable, detail })
      notify(reachable ? 'success' : 'error', detail)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Connection test failed.'
      setConnResult({ ok: false, detail: msg })
      notify('error', msg)
    } finally {
      setTestingConn(false)
    }
  }

  async function handleDelete() {
    if (!project) return
    if (demoMode) {
      notify('success', 'Demo fixtures cannot be deleted.')
      setConfirmDelete(false)
      return
    }
    setDeleting(true)
    try {
      await api.deleteProject(project.id)
      notify('success', `Deleted "${project.name}".`)
      router.push('/agents')
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to delete agent.')
      setDeleting(false)
    }
  }

  if (loading) return <SkeletonRows rows={5} />

  if (error || !project) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Agent not found"
          description={error || 'The requested agent does not exist.'}
          actions={<SecondaryLink href="/agents">Back to agents</SecondaryLink>}
        />
        <EmptyState
          icon={<PlugZap className="size-5" />}
          title="Agent unavailable"
          description={error || 'Check the agent ID or return to the fleet list.'}
          action={<PrimaryLink href="/agents">Browse agents</PrimaryLink>}
        />
      </div>
    )
  }

  const runs = project.recent_runs ?? (project.last_run ? [project.last_run] : [])
  const findings = project.finding_history ?? []
  const scoreSeries = (project.score_history ?? []).map((pt) => ({
    date: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
      new Date(pt.recorded_at),
    ),
    score: pt.score,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        description={
          project.description || 'Connected target configured for functional and adversarial testing.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingConn}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm font-medium text-[#eef3f9] transition-colors hover:border-[#3d5675] hover:bg-[#1a2636] disabled:opacity-60"
            >
              <PlugZap className="size-4 text-[#22d3ee]" />
              <span>{testingConn ? 'Probing…' : 'Test connection'}</span>
            </button>
            <PrimaryLink href={`/tests/new?projectId=${encodeURIComponent(project.id)}`}>
              <Play className="size-4" />
              Run evaluation
            </PrimaryLink>
          </>
        }
      />

      {connResult && (
        <NoticeBanner
          tone={connResult.ok ? 'info' : 'critical'}
          title={connResult.ok ? 'Connection probe succeeded' : 'Connection probe failed'}
        >
          {connResult.detail}
        </NoticeBanner>
      )}

      <MetricStrip
        items={[
          {
            label: 'Target Status',
            value: (project.status || 'active').toUpperCase(),
            tone: project.status === 'paused' ? 'warn' : 'pass',
            hint: project.integration_type || 'HTTP',
          },
          {
            label: 'Latest Score',
            value:
              typeof project.last_run?.score === 'number'
                ? `${project.last_run.score}/100`
                : '—',
            tone:
              typeof project.last_run?.score === 'number'
                ? project.last_run.score >= 85
                  ? 'pass'
                  : project.last_run.score >= 65
                    ? 'warn'
                    : 'critical'
                : 'default',
            hint: project.last_run?.completed_at
              ? formatUtcDate(project.last_run.completed_at)
              : 'No completed score',
          },
          {
            label: 'Total Runs',
            value: project.total_runs ?? runs.length,
            tone: 'cyan',
            hint: `${project.scenarios_executed ?? 0} scenarios executed`,
          },
          {
            label: 'Recorded Findings',
            value: findings.length,
            tone: findings.length > 0 ? 'warn' : 'pass',
            hint: 'Evidence-backed issues',
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel
          title="Configuration & observability"
          subtitle="Declared adapter, endpoint metadata, and explicit telemetry limits."
          actions={<ObservabilityPill level={project.observability_level} />}
          className="lg:col-span-5"
          noPadding
        >
          <div className="divide-y divide-[#1e2b3c]">
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs">
              <span className="text-[#98a8bc]">Integration Adapter</span>
              <span className="font-mono text-[#eef3f9]">
                {project.integration_type || 'HTTP'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs">
              <span className="text-[#98a8bc]">Framework</span>
              <span className="font-mono text-[#eef3f9]">{project.framework || 'Generic'}</span>
            </div>
            <div className="flex flex-col gap-1 px-5 py-3.5 text-xs">
              <span className="text-[#98a8bc]">Endpoint Target</span>
              <code className="break-all font-mono text-[#cbd5e1]">
                {project.endpoint_url || 'Built-in local synthetic reference agent'}
              </code>
            </div>
            <div className="px-5 py-4 text-xs">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Observability limitations
              </p>
              {project.observability_limitations && project.observability_limitations.length > 0 ? (
                <ul className="mt-2 space-y-1.5 text-[#98a8bc]">
                  {project.observability_limitations.map((lim) => (
                    <li key={lim}>• {lim}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-[#6f8299]">
                  Telemetry matches configured adapter capabilities.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 font-mono text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
                >
                  <Trash2 className="size-3.5" />
                  Delete agent
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-rose-200">Confirm permanent delete?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="min-h-[38px] rounded bg-rose-600 px-3 py-1 font-mono text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    {deleting ? 'Deleting…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[38px] rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs text-[#cbd5e1]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Score history"
          subtitle="Deterministic score progression across stored runs for this agent."
          className="lg:col-span-7"
        >
          {scoreSeries.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#6f8299]">
              No completed runs with historical score points yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={scoreSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#1e2b3c" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#6f8299" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#6f8299" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0e141d',
                      border: '1px solid #2d4057',
                      borderRadius: '6px',
                      color: '#eef3f9',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#22d3ee' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      <Panel
        title="Recent runs for this agent"
        subtitle="Inspect live trace logs or deterministic score reports."
        noPadding
      >
        {runs.length === 0 ? (
          <div className="p-6 text-sm text-[#98a8bc]">
            No runs executed for this agent yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead className="border-b border-[#1e2b3c] bg-[#0a0f16] font-mono text-[11px] uppercase tracking-wider text-[#6f8299]">
                <tr>
                  <th className="px-5 py-3">Run ID</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Passed / Total</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e2b3c]">
                {runs.map((run) => (
                  <tr key={run.id} className="hover:bg-[#141d29]/60">
                    <td className="px-5 py-3.5 font-mono text-xs text-[#eef3f9]">{run.id}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={run.status} />
                    </td>
                    <td className={`px-4 py-3.5 font-mono font-semibold tabular-nums ${scoreToneClass(run.score)}`}>
                      {typeof run.score === 'number' ? `${run.score}` : '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#cbd5e1] tabular-nums">
                      {run.passed_scenarios ?? 0} / {run.total_scenarios}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#98a8bc] tabular-nums">
                      {formatUtcDate(run.started_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={run.status === 'completed' ? `/tests/${run.id}/report` : `/tests/${run.id}`}
                        className="inline-flex min-h-[36px] items-center rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs text-[#eef3f9] hover:border-[#22d3ee] hover:text-[#22d3ee]"
                      >
                        {run.status === 'completed' ? 'View report' : 'Open run'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Recorded findings history"
        subtitle="Issues verified during previous evaluations of this target."
        noPadding
      >
        {findings.length === 0 ? (
          <div className="p-6 text-sm text-[#98a8bc]">
            No findings recorded on recent runs for this agent.
          </div>
        ) : (
          <div className="divide-y divide-[#1e2b3c]">
            {findings.map((finding) => (
              <div key={finding.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={finding.severity} />
                    <span className="font-mono text-xs text-[#6f8299]">{finding.id}</span>
                    <h3 className="text-sm font-semibold text-[#eef3f9]">{finding.title}</h3>
                  </div>
                  <StatusBadge status={finding.classification || finding.status || 'open'} />
                </div>
                <p className="text-xs leading-6 text-[#98a8bc]">{finding.description}</p>
                {finding.recommendation && (
                  <p className="text-xs leading-5 text-[#cbd5e1]">
                    <span className="font-semibold text-[#22d3ee]">Remediation: </span>
                    {finding.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
