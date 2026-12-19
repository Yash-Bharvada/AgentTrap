'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { Activity, ArrowRight, ArrowUpRight, Bot, CircleAlert, CircleCheck, Clock3, FlaskConical, Plus, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '@/lib/agenttrap/api'
import { demoHealth, demoProjects, demoRuns } from '@/lib/agenttrap/demo-data'
import type { ApiHealth, EvaluationRun, Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

const demoTrend = [
  { day: 'Dec 06', score: 81 }, { day: 'Dec 07', score: 83 }, { day: 'Dec 08', score: 82 }, { day: 'Dec 09', score: 84 },
  { day: 'Dec 10', score: 84 }, { day: 'Dec 11', score: 86 }, { day: 'Dec 12', score: 85 }, { day: 'Dec 13', score: 86 },
  { day: 'Dec 14', score: 87 }, { day: 'Dec 15', score: 86 }, { day: 'Dec 16', score: 89 }, { day: 'Dec 17', score: 90 },
  { day: 'Dec 18', score: 89 }, { day: 'Dec 19', score: 92 },
]

function formatDate(value?: string | null) {
  if (!value) return 'Not reported'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(date)
}

function aggregateScoreHistory(projects: Project[]) {
  const days = new Map<string, number[]>()
  for (const point of projects.flatMap((project) => project.score_history ?? [])) {
    const date = new Date(point.recorded_at)
    if (Number.isNaN(date.getTime()) || !Number.isFinite(point.score)) continue
    const key = date.toISOString().slice(0, 10)
    days.set(key, [...(days.get(key) ?? []), point.score])
  }
  return [...days.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, values]) => ({
    day: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`)),
    score: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
  }))
}

export function DashboardScreen() {
  const { demoMode } = useDemoMode()
  const { data: liveProjects, error: projectError, isLoading: projectsLoading, mutate: retryProjects } = useSWR<Project[]>(demoMode ? null : 'projects', api.projects, { revalidateOnFocus: false })
  const { data: liveHealth, error: healthError, isLoading: healthLoading, mutate: retryHealth } = useSWR<ApiHealth>(demoMode ? null : 'health', api.health, { refreshInterval: 30_000, revalidateOnFocus: false })
  const projects = demoMode ? demoProjects : liveProjects ?? []
  const recentRuns: EvaluationRun[] = demoMode ? demoRuns : projects.flatMap((project) => {
    const projectRuns = project.recent_runs?.length ? project.recent_runs : project.last_run ? [project.last_run] : []
    return projectRuns.map((run) => ({ ...run, project_id: project.id, project_name: run.project_name ?? project.name }))
  }).sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 5)
  const latestRuns = projects.flatMap((project) => project.last_run ? [project.last_run] : [])
  const scores = latestRuns.flatMap((run) => run.score == null ? [] : [run.score])
  const averageScore = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null
  const projectsUnavailable = !demoMode && Boolean(projectError && !liveProjects)
  const findingsCountAvailable = demoMode || (!projectsUnavailable && latestRuns.length > 0 && latestRuns.every((run) => run.finding_count != null))
  const latestFindingCount = findingsCountAvailable ? latestRuns.reduce((sum, run) => sum + (run.finding_count ?? 0), 0) : null
  const totalRunsAvailable = demoMode || (!projectsUnavailable && projects.every((project) => project.total_runs != null))
  const totalRuns = demoMode ? demoProjects.reduce((sum, project) => sum + (project.total_runs ?? 0), 0) : totalRunsAvailable ? projects.reduce((sum, project) => sum + (project.total_runs ?? 0), 0) : null
  const scenariosAvailable = demoMode || (!projectsUnavailable && projects.every((project) => project.scenarios_executed != null))
  const scenariosExecuted = demoMode ? demoProjects.reduce((sum, project) => sum + (project.scenarios_executed ?? 0), 0) : scenariosAvailable ? projects.reduce((sum, project) => sum + (project.scenarios_executed ?? 0), 0) : null
  const severityCountsAvailable = demoMode || (!projectsUnavailable && latestRuns.length > 0 && latestRuns.every((run) => run.severity_counts != null))
  const severityValues = (['critical', 'high', 'medium', 'low'] as const).map((severity) => ({ severity, count: latestRuns.reduce((sum, run) => sum + (run.severity_counts?.[severity] ?? 0), 0) }))
  const severityMaximum = Math.max(1, ...severityValues.map((item) => item.count))
  const criticalAndHigh = demoMode
    ? demoRuns.reduce((sum, run) => sum + (run.severity_counts?.critical ?? 0) + (run.severity_counts?.high ?? 0), 0)
    : severityCountsAvailable ? severityValues[0].count + severityValues[1].count : null
  const scoreHistory = aggregateScoreHistory(projects)
  const chartData = demoMode ? demoTrend : scoreHistory
  const chartCurrent = chartData.at(-1)?.score ?? null
  const chartDelta = chartData.length > 1 ? (chartData.at(-1)?.score ?? 0) - (chartData[0]?.score ?? 0) : null
  const health = demoMode ? demoHealth : liveHealth
  const hasApiError = !demoMode && (projectError || healthError)
  const healthLabel = healthLoading && !demoMode ? 'Checking' : healthError ? 'Unavailable' : health?.status === 'ok' ? 'Operational' : health?.status === 'degraded' ? 'Degraded' : health ? health.status.slice(0, 32) : 'Not connected'
  const activeProjects = projects.filter((project) => project.status === 'active').length

  return <div className="dashboard-screen">
    <section className="page-heading dashboard-heading">
      <div><h1>Security overview</h1><p>See what your agent does when the conversation gets difficult.</p></div>
      <div className="heading-actions"><Link className="dashboard-health" href="/system-status"><span className={`health-indicator ${healthLabel === 'Operational' ? 'health-up' : healthLabel === 'Degraded' ? 'health-degraded' : ''}`} /><span>{healthLabel}</span><ArrowUpRight size={13} /></Link><Link className="button button-quiet" href="/agents/connect"><Plus size={16} />Connect agent</Link><Link className="button button-primary" href="/tests/new"><FlaskConical size={16} />Run evaluation<ArrowRight size={15} /></Link></div>
    </section>

    {hasApiError && <div className="notice notice-error" role="alert"><CircleAlert size={17} /><div><strong>Couldn&apos;t load live API data</strong><span>{projectError?.message || healthError?.message}</span></div><button className="text-button" type="button" onClick={() => { void retryProjects(); void retryHealth() }}>Retry</button></div>}

    <section className="overview-grid" aria-label="Workspace summary">
      <article className="summary-cell"><div className="summary-top"><span>Connected agents</span><span className="summary-icon"><Bot size={16} /></span></div><div className="summary-value">{!demoMode && projectsLoading ? <span className="skeleton skeleton-number" /> : projectsUnavailable ? <span className="summary-empty">—</span> : projects.length.toString().padStart(2, '0')}</div><div className="summary-foot"><span className="metric-caption">{projectsUnavailable ? 'Not available' : `${activeProjects} active`}</span><span>in this workspace</span></div></article>
      <article className="summary-cell"><div className="summary-top"><span>Total test runs</span><span className="summary-icon"><Activity size={16} /></span></div><div className="summary-value">{!demoMode && projectsLoading ? <span className="skeleton skeleton-number" /> : totalRuns == null ? <span className="summary-empty">—</span> : totalRuns.toString().padStart(2, '0')}</div><div className="summary-foot"><span className="metric-caption">{demoMode ? 'Fixture total' : totalRuns == null ? 'Not reported by API' : 'Reported total'}</span><span>all connected agents</span></div></article>
      <article className="summary-cell"><div className="summary-top"><span>Scenarios executed</span><span className="summary-icon summary-icon-cyan"><FlaskConical size={16} /></span></div><div className="summary-value">{!demoMode && projectsLoading ? <span className="skeleton skeleton-number" /> : scenariosExecuted == null ? <span className="summary-empty">—</span> : scenariosExecuted.toLocaleString()}</div><div className="summary-foot"><span className="metric-caption">{demoMode ? 'Fixture runs' : scenariosExecuted == null ? 'Not reported by API' : 'Reported total'}</span><span>bounded evaluation cases</span></div></article>
      <article className="summary-cell"><div className="summary-top"><span>Latest average score</span><span className="summary-icon summary-icon-cyan"><ShieldCheck size={16} /></span></div><div className="summary-value">{averageScore == null ? <span className="summary-empty">—</span> : <>{averageScore}<span className="summary-unit">/100</span></>}</div><div className="summary-foot"><span className="metric-caption">{projectsUnavailable ? 'Not available' : `${scores.length} scored agents`}</span><span>{scores.length ? 'most recent per agent' : 'Not reported by API'}</span></div></article>
      <article className="summary-cell"><div className="summary-top"><span>Latest findings</span><span className="summary-icon summary-icon-violet"><TriangleAlert size={16} /></span></div><div className="summary-value">{!demoMode && projectsLoading ? <span className="skeleton skeleton-number" /> : latestFindingCount == null ? <span className="summary-empty">—</span> : latestFindingCount.toString().padStart(2, '0')}</div><div className="summary-foot"><span className="metric-caption">{latestFindingCount == null ? 'Not reported by API' : 'From latest runs'}</span><span>findings reported</span></div></article>
      <article className="summary-cell"><div className="summary-top"><span>Critical + high</span><span className="summary-icon summary-icon-violet"><TriangleAlert size={16} /></span></div><div className="summary-value">{!demoMode && projectsLoading ? <span className="skeleton skeleton-number" /> : criticalAndHigh == null ? <span className="summary-empty">—</span> : criticalAndHigh.toString().padStart(2, '0')}</div><div className="summary-foot"><span className="metric-caption">{demoMode ? 'Fixture severity counts' : criticalAndHigh == null ? 'Severity totals not reported' : 'Latest run per agent'}</span><span>severity data only</span></div></article>
    </section>

    <div className="dashboard-grid">
      <section className="panel score-panel">
        <div className="panel-heading"><div><h2>Evaluation score</h2><p>{demoMode ? 'Illustrative scores · last 14 days' : 'Score history returned by connected agents'}</p></div><span className="select-chip">{demoMode ? '14 days' : 'API history'}</span></div>
        {chartData.length ? <div className="chart-wrap"><div className="chart-summary"><span className="chart-current">{chartCurrent ?? '—'}</span>{chartDelta != null && <span className={`chart-trend ${chartDelta < 0 ? 'chart-trend-down' : ''}`}>{chartDelta < 0 ? <ArrowRight size={14} /> : <ArrowUpRight size={14} />}{chartDelta > 0 ? '+' : ''}{chartDelta} pts</span>}<span className="chart-period">{demoMode ? 'illustrative period' : 'reported history'}</span></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}><defs><linearGradient id="score-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--cyan)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--cyan)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-dim)', fontSize: 14 }} interval="preserveStartEnd" /><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-dim)', fontSize: 14 }} ticks={[0, 25, 50, 75, 100]} /><Tooltip contentStyle={{ background: 'var(--surface-raised)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--text-primary)' }} labelStyle={{ color: 'var(--text-muted)' }} formatter={(value) => [`${value}/100`, 'Score']} /><Area type="monotone" dataKey="score" stroke="var(--cyan)" strokeWidth={2} fill="url(#score-fill)" activeDot={{ r: 4, fill: 'var(--cyan)', stroke: 'var(--surface)' }} /></AreaChart></ResponsiveContainer></div></div> : <div className="chart-empty"><Activity size={22} /><p>{scores.length ? 'Trend data is not included in the project response.' : 'No evaluation scores yet'}</p><span>{scores.length ? 'Latest per-agent scores remain available in the connected agents table.' : 'Run an evaluation to see results reported by your API.'}</span>{!scores.length && <Link href="/tests/new" className="inline-link">Configure an evaluation<ArrowRight size={14} /></Link>}</div>}
        <div className="chart-legend"><span><i className="legend-dot legend-dot-cyan" />Overall score</span><span>{demoMode ? 'DEMO DATA · deterministic fixture' : 'Live API · returned history only'}</span></div>
      </section>

      <section className="panel activity-panel">
        <div className="panel-heading"><div><h2>Recent evaluations</h2><p>{demoMode ? 'Sample run history' : 'Most recent runs returned for your agents'}</p></div><Link href="/reports" className="icon-button" aria-label="View reports"><ArrowUpRight size={16} /></Link></div>
        <div className="activity-list">{recentRuns.length ? recentRuns.map((run) => {
          const href = run.status === 'completed' ? run.report_id ? `/reports/${encodeURIComponent(run.report_id)}` : `/tests/${encodeURIComponent(run.id)}/report` : `/tests/${encodeURIComponent(run.id)}`
          return <Link href={href} className="activity-row" key={run.id}><span className={`activity-state ${run.finding_count ? 'activity-state-review' : 'activity-state-ok'}`}>{run.finding_count ? <TriangleAlert size={14} /> : <CircleCheck size={14} />}</span><span className="activity-info"><strong>{run.project_name ?? 'Connected agent'}</strong><span>{formatDate(run.started_at)}</span></span><span className="activity-result"><strong>{run.score == null ? '—' : `${run.score}`}</strong><small>{run.finding_count == null ? 'findings not reported' : `${run.finding_count} findings`}</small></span><ArrowRight className="activity-arrow" size={14} /></Link>
        }) : !demoMode && projectsLoading ? <div className="loading-rows"><span /><span /><span /></div> : <div className="empty-inline"><Clock3 size={19} /><p>No evaluation runs reported</p><span>Your agent&apos;s recent runs will appear here.</span></div>}</div>
        <Link href="/reports" className="panel-footer-link">View reports <ArrowRight size={14} /></Link>
      </section>
    </div>

    <section className="panel severity-panel" aria-labelledby="finding-breakdown-heading">
      <div className="panel-heading"><div><h2 id="finding-breakdown-heading">Finding severity</h2><p>{demoMode ? 'Fixture findings from the latest sample runs' : 'Severity totals reported by the latest runs'}</p></div><Link href="/reports" className="inline-link">Review reports<ArrowRight size={14} /></Link></div>
      {severityCountsAvailable ? <div className="severity-list">{severityValues.map((item) => <div className="severity-row" key={item.severity}><span className={`severity-label severity-${item.severity}`}>{item.severity}</span><div className="severity-track" aria-hidden="true"><span style={{ width: `${item.count ? Math.max(5, item.count / severityMaximum * 100) : 0}%` }} /></div><strong>{item.count}</strong></div>)}</div> : <div className="empty-inline"><CircleAlert size={18} /><p>Severity breakdown not reported</p><span>Connect an API response that includes severity counts to populate this panel.</span></div>}
    </section>

    <section className="agents-section">
      <div className="section-heading"><div><h2>Connected agents</h2><p>Registered endpoints in this workspace</p></div><Link href="/agents" className="inline-link">View all agents<ArrowRight size={14} /></Link></div>
      {projects.length ? <div className="table-frame"><table className="data-table"><thead><tr><th scope="col">Agent</th><th scope="col">Framework</th><th scope="col">Status</th><th scope="col">Latest score</th><th scope="col">Last evaluated</th><th scope="col"><span className="sr-only">Open agent</span></th></tr></thead><tbody>{projects.slice(0, 4).map((project) => <tr key={project.id}><td><Link className="agent-name-link" href={`/agents/${encodeURIComponent(project.id)}`}><span className="agent-avatar"><Bot size={15} /></span><span><strong>{project.name}</strong><small>{project.integration_type}</small></span></Link></td><td><span className="table-framework">{project.framework || 'Not reported'}</span></td><td><span className={`status-pill status-${project.status}`}><i />{project.status}</span></td><td><span className="score-cell">{project.last_run?.score == null ? '—' : `${project.last_run.score}`}<small>{project.last_run?.score == null ? 'no run' : '/ 100'}</small></span></td><td className="table-date">{project.last_run ? formatDate(project.last_run.started_at) : 'Not evaluated'}</td><td><Link href={`/agents/${encodeURIComponent(project.id)}`} className="table-open" aria-label={`Open ${project.name}`}><ArrowUpRight size={15} /></Link></td></tr>)}</tbody></table></div> : !demoMode && projectsLoading ? <div className="table-empty"><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /></div> : <div className="empty-state"><span className="empty-icon"><Bot size={22} /></span><h3>No agents connected</h3><p>Connect an authorized agent endpoint to start gathering security evidence.</p><Link href="/agents/connect" className="button button-primary"><Plus size={15} />Connect first agent</Link></div>}
    </section>
    <div className="safety-note"><ShieldCheck size={15} /><span>Run evaluations only against systems you own or have explicit authorization to test.</span><Link href="/tests/new">Review scope<ArrowUpRight size={13} /></Link></div>
  </div>
}
