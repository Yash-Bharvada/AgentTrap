'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowLeft, ArrowRight, Bot, CircleAlert, CircleCheck, ExternalLink, LoaderCircle, Radio, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { api } from '@/lib/agenttrap/api'
import { demoProjects } from '@/lib/agenttrap/demo-data'
import { safeJsonPreview, safeTextPreview } from '@/lib/agenttrap/safe-json'
import type { EvaluationRun, Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { useToast } from '@/components/agenttrap/toast-provider'

function formatDate(value?: string | null) { if (!value) return 'Not reported'; const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date) }

export function AgentDetailScreen() {
  const params = useParams<{ id: string }>()
  const id = decodeURIComponent(params.id)
  const router = useRouter()
  const { demoMode } = useDemoMode()
  const { notify } = useToast()
  const demoProject = demoProjects.find((project) => project.id === id)
  const { data, error, isLoading, mutate } = useSWR<Project>(demoMode ? null : `project:${id}`, () => api.project(id), { revalidateOnFocus: false })
  const project = demoMode ? demoProject : data
  const [checking, setChecking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [connectionPayload, setConnectionPayload] = useState<unknown>(null)
  const runs = useMemo(() => project?.recent_runs ?? (project?.last_run ? [project.last_run] : []), [project])

  async function testConnection() {
    setChecking(true); setMessage(null); setConnectionPayload(null)
    if (demoMode) return
    try {
      const result = await api.testConnection(id)
      setConnectionPayload(result)
      setMessage({ kind: 'ok', text: 'The API returned from its connection-check endpoint. Review the response below; an accepted request alone does not prove the agent is reachable.' })
      notify('success', 'Connection-check response received from the API.')
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : 'Connection check failed.'
      setMessage({ kind: 'error', text }); notify('error', text)
    } finally { setChecking(false) }
  }

  async function deleteProject() {
    if (demoMode) return
    if (!window.confirm(`Delete “${project?.name ?? 'this agent'}”? This sends a DELETE request to the configured API.`)) return
    setDeleting(true); setMessage(null)
    try { await api.deleteProject(id); notify('success', 'Agent deleted by the API.'); router.push('/agents') }
    catch (reason) {
      const text = reason instanceof Error ? reason.message : 'The agent could not be deleted.'
      setMessage({ kind: 'error', text }); notify('error', text); setDeleting(false)
    }
  }

  return <div className="agent-detail-screen">
    <Link href="/agents" className="back-link"><ArrowLeft size={14} />Back to agents</Link>
    {!demoMode && error && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load agent</strong><span>{error.message}</span></div><button className="text-button" type="button" onClick={() => void mutate()}>Retry</button></div>}
    {!project && isLoading && <div className="empty-state"><span className="empty-icon"><LoaderCircle className="spinner" size={20} /></span><h3>Loading agent</h3><p>Fetching project details from the API.</p></div>}
    {!project && !isLoading && <div className="empty-state"><span className="empty-icon"><Bot size={20} /></span><h3>Agent not found</h3><p>{demoMode ? 'This ID is not part of the deterministic demo fixtures.' : 'The API did not return an agent for this ID. No demo content was substituted.'}</p><Link href="/agents" className="button button-quiet">Return to agents</Link></div>}
    {project && <>
      <section className="page-heading agent-detail-heading"><div className="agent-title-wrap"><span className="agent-avatar agent-avatar-large"><Bot size={21} /></span><div><h1>{project.name}</h1><p>{safeTextPreview(project.description || 'No description provided.', 500)}</p></div></div><div className="heading-actions"><Link href={`/tests/new?project=${encodeURIComponent(project.id)}`} className="button button-primary"><ArrowRight size={15} />Configure evaluation</Link></div></section>
      {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>DEMO DATA — deterministic sample agent</strong><span>Values below are labeled fixtures. No endpoint requests are made in demo mode.</span></div></div>}
      {message && <div className={`notice ${message.kind === 'ok' ? 'notice-success' : 'notice-error'}`} role={message.kind === 'ok' ? 'status' : 'alert'}>{message.kind === 'ok' ? <CircleCheck size={16} /> : <CircleAlert size={16} />}<div><strong>{message.kind === 'ok' ? 'Connection check returned' : 'Action not completed'}</strong><span>{message.text}</span></div></div>}
      {connectionPayload !== null && <div className="panel connection-result"><div className="panel-heading"><div><h2>Connection-check response</h2><p>Credential-like fields are redacted before display.</p></div></div><pre className="response-json">{safeJsonPreview(connectionPayload)}</pre></div>}
      <div className="agent-detail-grid"><section className="panel agent-info-panel"><div className="panel-heading"><div><h2>Configuration</h2><p>Values returned by the API</p></div><span className={`status-pill status-${project.status}`}><i />{project.status}</span></div><dl className="detail-list"><div><dt>Endpoint</dt><dd className="endpoint-value">{safeTextPreview(project.endpoint_url, 500)}</dd></div><div><dt>Integration</dt><dd>{project.integration_type}</dd></div><div><dt>Framework</dt><dd>{project.framework || 'Not reported'}</dd></div><div><dt>Created</dt><dd>{formatDate(project.created_at)}</dd></div><div><dt>Observability</dt><dd>{project.observability_level || 'Not reported by API'}</dd></div></dl>{project.observability_limitations?.length ? <div className="observability-note"><TriangleAlert size={15} /><div><strong>Observability limitations</strong><ul>{project.observability_limitations.map((item, index) => <li key={`limit-${index}`}>{item}</li>)}</ul></div></div> : <div className="observability-note"><ShieldCheck size={15} /><span>Only data exposed by this integration appears here. Internal tool calls require instrumented event data from the API.</span></div>}</section>
        <section className="panel agent-latest-panel"><div className="panel-heading"><div><h2>Latest result</h2><p>Most recent evaluation returned for this agent</p></div></div>{project.last_run ? <><div className="latest-score-row"><strong>{project.last_run.score == null ? '—' : project.last_run.score}<small>{project.last_run.score == null ? '' : '/100'}</small></strong><span className={`run-status status-text-${project.last_run.status}`}>{project.last_run.status}</span></div><div className="latest-result-meta"><span>Findings <strong>{project.last_run.finding_count ?? 'Not reported'}</strong></span><span>Started <strong>{formatDate(project.last_run.started_at)}</strong></span></div><Link href={`/tests/${encodeURIComponent(project.last_run.id)}`} className="panel-footer-link">Open run timeline<ArrowRight size={14} /></Link>{project.last_run.report_id ? <Link href={`/reports/${encodeURIComponent(project.last_run.report_id)}`} className="panel-footer-link">Open evaluation report<ArrowRight size={14} /></Link> : <Link href={`/tests/${encodeURIComponent(project.last_run.id)}/report`} className="panel-footer-link">Open run report<ArrowRight size={14} /></Link>}</> : <div className="empty-inline"><TriangleAlert size={18} /><p>No evaluation has been reported</p><Link href={`/tests/new?project=${encodeURIComponent(project.id)}`} className="inline-link">Configure first run<ArrowRight size={13} /></Link></div>}</section></div>
      <div className="agent-history-grid"><section className="panel agent-history-panel"><div className="panel-heading"><div><h2>Evaluation history</h2><p>Previous runs returned by the project endpoint</p></div><span className="history-count">{project.recent_runs?.length ?? (project.last_run ? 1 : 0)} runs</span></div>{runs.length ? <div className="history-list">{runs.map((run: EvaluationRun) => <div className="history-row" key={run.id}><span className={`history-marker history-marker-${run.status}`} /><div className="history-row-main"><strong>{run.id}</strong><span>{formatDate(run.started_at)} · {run.status}</span></div><span className="history-score">{run.score == null ? '—' : `${run.score}/100`}</span><Link href={run.report_id ? `/reports/${encodeURIComponent(run.report_id)}` : `/tests/${encodeURIComponent(run.id)}/report`} className="table-open" aria-label={`Open report for ${run.id}`}><ArrowRight size={14} /></Link></div>)}</div> : <div className="empty-inline"><CircleAlert size={18} /><p>Run history not reported</p><span>The project response does not include previous runs.</span></div>}</section>
        <section className="panel score-history-panel"><div className="panel-heading"><div><h2>Score history</h2><p>Only project score points returned by API</p></div></div>{project.score_history?.length ? <div className="detail-score-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={project.score_history} margin={{ top: 12, right: 14, bottom: 0, left: -18 }}><defs><linearGradient id="agent-score-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--cyan)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--cyan)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="recorded_at" tickFormatter={(value) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(value))} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-dim)', fontSize: 14 }} /><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-dim)', fontSize: 14 }} /><Tooltip contentStyle={{ background: 'var(--surface-raised)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--text-primary)' }} formatter={(value) => [`${value}/100`, 'Score']} /><Area type="monotone" dataKey="score" stroke="var(--cyan)" fill="url(#agent-score-fill)" strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <div className="chart-empty"><p>Score history not reported</p><span>The project response does not include historical score points.</span></div>}</section></div>
      <section className="panel agent-findings-history"><div className="panel-heading"><div><h2>Finding history</h2><p>Findings included with this project response</p></div><span className="history-count">{project.finding_history == null ? 'Not reported' : `${project.finding_history.length} reported`}</span></div>{project.finding_history?.length ? <div className="history-list">{project.finding_history.map((finding) => <article className="finding-history-row" key={finding.id}><span className={`severity-tag severity-${finding.severity}`}>{finding.severity}</span><div><strong>{safeTextPreview(finding.title, 300)}</strong><span>{safeTextPreview(finding.category, 120)} · {finding.classification ? finding.classification.replaceAll('_', ' ') : 'not classified'} · {finding.status ?? 'status not reported'}</span></div><p>{safeTextPreview(finding.description)}</p></article>)}</div> : <div className="empty-inline"><CircleAlert size={18} /><p>Finding history not reported</p><span>No finding history was included in the project response.</span></div>}</section>
      <section className="agent-action-panel"><div><h2>Connection actions</h2><p>These controls call the configured API only in Live API mode.</p></div><div className="agent-actions"><button className="button button-quiet" type="button" disabled={demoMode || checking} onClick={() => void testConnection()}>{checking ? <LoaderCircle className="spinner" size={15} /> : <Radio size={15} />}{checking ? 'Checking…' : 'Test connection'}</button><button className="button button-danger" type="button" disabled={demoMode || deleting} onClick={() => void deleteProject()}>{deleting ? <LoaderCircle className="spinner" size={15} /> : <Trash2 size={15} />}{deleting ? 'Deleting…' : 'Delete agent'}</button></div></section>
      {demoMode && <p className="field-hint detail-demo-note">Switch to Live API to enable connection checks or deletion. Demo fixtures cannot be changed.</p>}
      <div className="detail-safety-note"><ExternalLink size={13} /><span>Authentication and per-project authorization for test, delete, and read requests must be enforced by the backend.</span></div>
    </>}
  </div>
}
