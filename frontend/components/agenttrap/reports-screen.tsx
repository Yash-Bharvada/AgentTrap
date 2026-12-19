'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { useMemo, useState } from 'react'
import { ArrowRight, CircleAlert, FileText, Search, ShieldCheck, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { api } from '@/lib/agenttrap/api'
import { demoProjects, demoRuns } from '@/lib/agenttrap/demo-data'
import type { EvaluationRun, Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

function formatDate(value?: string | null) {
  if (!value) return 'Not reported'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)
}

export function ReportsScreen() {
  const { demoMode } = useDemoMode()
  const { data, error, isLoading, mutate } = useSWR<Project[]>(demoMode ? null : 'projects', api.projects, { revalidateOnFocus: false })
  const projects = demoMode ? demoProjects : data ?? []
  const reports: EvaluationRun[] = demoMode ? demoRuns.filter((run) => run.report_id) : projects.flatMap((project) => {
    const runs = project.recent_runs?.length ? project.recent_runs : project.last_run ? [project.last_run] : []
    return runs.map((run) => ({ ...run, project_id: project.id, project_name: run.project_name ?? project.name }))
  }).sort((a, b) => b.started_at.localeCompare(a.started_at))
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const filteredReports = useMemo(() => reports.filter((report) => `${report.project_name ?? ''} ${report.id}`.toLowerCase().includes(query.trim().toLowerCase()) && (status === 'all' || report.status === status)), [reports, query, status])
  const unavailable = !demoMode && Boolean(error && !data)

  return <div className="reports-screen">
    <section className="page-heading"><div><h1>Reports</h1><p>Evaluation reports returned for connected agents.</p></div><span className="report-total"><FileText size={15} />{demoMode ? `${reports.length} fixtures` : `${reports.length} returned`}</span></section>
    {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>Deterministic demo reports</strong><span>All scores and outcomes are illustrative fixtures, not live evaluation results.</span></div></div>}
    {!demoMode && error && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load reports</strong><span>{error.message}</span></div><button type="button" className="text-button" onClick={() => void mutate()}>Retry</button></div>}
    <div className="report-toolbar"><label className="search-field"><Search size={15} /><span className="sr-only">Search reports</span><input maxLength={120} placeholder="Search agent or run ID" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="filter-field"><SlidersHorizontal size={15} /><span className="sr-only">Filter by run status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="completed">Completed</option><option value="running">Running</option><option value="failed">Failed</option><option value="queued">Queued</option></select></label></div>
    {!demoMode && isLoading && !data && <div className="table-empty"><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /></div>}
    {unavailable ? <div className="empty-state"><span className="empty-icon"><CircleAlert size={20} /></span><h3>Reports unavailable</h3><p>The project list could not be read from the API. No fixture reports were substituted.</p><button type="button" className="button button-quiet" onClick={() => void mutate()}>Retry</button></div> : filteredReports.length ? <div className="table-frame report-table-frame"><table className="data-table"><thead><tr><th scope="col">Agent</th><th scope="col">Run ID</th><th scope="col">Status</th><th scope="col">Score</th><th scope="col">Findings</th><th scope="col">Started</th><th scope="col"><span className="sr-only">Open report</span></th></tr></thead><tbody>{filteredReports.map((report) => <tr key={report.id}><td><span className="agent-name-link"><span className="agent-avatar"><FileText size={14} /></span><span><strong>{report.project_name ?? 'Agent'}</strong><small>{demoMode ? 'Demo fixture' : 'Run returned by project API'}</small></span></span></td><td><code className="report-run-id">{report.id}</code></td><td><span className={`status-pill status-${report.status}`}><i />{report.status}</span></td><td className="score-cell">{report.score ?? '—'}<small>{report.score == null ? '' : '/ 100'}</small></td><td>{report.finding_count ?? 'Not reported'}</td><td className="table-date">{formatDate(report.started_at)}</td><td><Link href={`/tests/${encodeURIComponent(report.id)}/report`} className="table-open" aria-label={`Open report for ${report.project_name ?? report.id}`}><ArrowRight size={15} /></Link></td></tr>)}</tbody></table></div> : !isLoading && !unavailable && <div className="empty-state"><span className="empty-icon"><ShieldCheck size={20} /></span><h3>{query || status !== 'all' ? 'No reports match these filters' : 'No reports available'}</h3><p>{query || status !== 'all' ? 'Adjust the search or status filter to see more results.' : 'Reports appear here after a project response includes evaluation runs.'}</p>{!query && status === 'all' && <Link href="/tests/new" className="button button-primary"><TriangleAlert size={15} />Configure evaluation<ArrowRight size={14} /></Link>}</div>}
    <div className="report-list-note"><ShieldCheck size={14} /><span>This list uses run history returned by the projects endpoint. Historical reports not included in that response are not requested through an undocumented API.</span></div>
  </div>
}
