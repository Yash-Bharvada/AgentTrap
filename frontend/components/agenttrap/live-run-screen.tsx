'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { useState } from 'react'
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Clock3, FileText, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { api } from '@/lib/agenttrap/api'
import { demoEventsByRun, demoRuns } from '@/lib/agenttrap/demo-data'
import { safeJsonPreview, safeTextPreview } from '@/lib/agenttrap/safe-json'
import type { EvaluationRun, ExecutionEvent } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

function dateLabel(value?: string | null) { if (!value) return 'Not reported'; const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(date) }
function EvidenceBlock({ label, value }: { label: string; value: unknown }) { if (value == null) return null; return <div className="event-evidence"><h4>{label}</h4><pre>{safeJsonPreview(value)}</pre></div> }

export function LiveRunScreen() {
  const params = useParams<{ id: string }>()
  const id = decodeURIComponent(params.id)
  const { demoMode } = useDemoMode()
  const demoRun = demoRuns.find((item) => item.id === id)
  const { data: liveRun, error: runError, isLoading, mutate: retryRun } = useSWR<EvaluationRun>(demoMode ? null : `run:${id}`, () => api.run(id), { refreshInterval: (run) => run?.status === 'running' || run?.status === 'queued' ? 1500 : 0, revalidateOnFocus: false })
  const { data: liveEvents, error: eventsError, isLoading: eventsLoading, mutate: retryEvents } = useSWR<ExecutionEvent[]>(demoMode || !liveRun ? null : `events:${id}`, () => api.events(id), { refreshInterval: liveRun?.status === 'running' || liveRun?.status === 'queued' ? 1500 : 0, revalidateOnFocus: false })
  const [visibleCount, setVisibleCount] = useState(10)
  const run = demoMode ? demoRun : liveRun
  const events = demoMode ? demoEventsByRun[id] ?? [] : liveEvents ?? []
  const isMissing = demoMode ? !demoRun : Boolean(runError)
  const reportHref = run?.report_id ? `/reports/${encodeURIComponent(run.report_id)}` : `/tests/${encodeURIComponent(id)}/report`
  const percentage = run?.total_scenarios && run.completed_scenarios != null ? Math.min(100, Math.round((run.completed_scenarios / run.total_scenarios) * 100)) : null

  const isDone = run?.status === 'completed' || run?.status === 'completed_with_errors'
  return <div className="live-run-screen">
    <Link href="/tests/new" className="back-link"><ArrowLeft size={14} />Evaluation setup</Link>
    <section className="page-heading live-run-heading"><div><h1>Evaluation timeline</h1><p>{run?.project_name ?? 'Agent evaluation'} <span className="crumb-slash">·</span> <code className="run-id">{run?.id ?? id}</code></p></div>{run && <div className="run-heading-actions"><span className={`status-pill status-${run.status}`}><i />{run.status}</span>{isDone && <Link href={reportHref} className="button button-primary"><FileText size={15} />Open report<ArrowRight size={14} /></Link>}</div>}</section>
    {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>DEMO DATA — recorded fixture timeline</strong><span>These sample events are deterministic and were not emitted by a real evaluation run.</span></div></div>}
    {!demoMode && runError && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load run</strong><span>{runError.message}</span></div><button type="button" className="text-button" onClick={() => void retryRun()}><RefreshCw size={13} />Retry</button></div>}
    {!demoMode && eventsError && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load execution events</strong><span>{eventsError.message} Run status remains separate from the event stream.</span></div><button type="button" className="text-button" onClick={() => void retryEvents()}><RefreshCw size={13} />Retry events</button></div>}
    {!run && isLoading && <div className="empty-state"><span className="empty-icon"><LoaderCircle className="spinner" size={20} /></span><h3>Loading evaluation</h3><p>Reading run state from the AgentTrap API.</p></div>}
    {!run && isMissing && <div className="empty-state"><span className="empty-icon"><CircleAlert size={20} /></span><h3>Run not available</h3><p>{demoMode ? 'This run ID is not in the deterministic demo fixture.' : 'The API did not return this run. No demo events were substituted.'}</p><Link href="/reports" className="button button-quiet">Return to reports</Link></div>}
    {run && <>
      <section className="run-overview panel"><div className="run-progress-area"><div className="run-progress-head"><div><span>Scenario progress</span><strong>{run.completed_scenarios == null ? 'Not reported' : run.total_scenarios == null ? run.completed_scenarios : `${run.completed_scenarios} / ${run.total_scenarios}`}</strong></div>{percentage !== null && <span className="run-progress-percent">{percentage}%</span>}</div>{percentage !== null && <div className="progress-track" role="progressbar" aria-label="Scenario completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}><span style={{ width: `${percentage}%` }} /></div>}<p>{run.current_scenario ? <>Current scenario <strong>{safeTextPreview(run.current_scenario, 300)}</strong></> : run.status === 'completed' ? 'Run completed' : 'Current scenario not reported by API'}</p></div><div className="run-stat-grid"><div><span>Passed</span><strong>{run.passed_scenarios ?? '—'}</strong></div><div><span>Failed</span><strong>{run.failed_scenarios ?? '—'}</strong></div><div><span>Findings</span><strong>{run.finding_count ?? '—'}</strong></div><div><span>Score</span><strong>{run.score == null ? '—' : `${run.score}/100`}</strong></div></div><div className="run-meta-row"><span><Clock3 size={13} />Started {dateLabel(run.started_at)}</span><span><CircleCheck size={13} />Completed {dateLabel(run.completed_at)}</span><span>{run.intensity ? `Intensity: ${run.intensity}` : 'Intensity not reported'}</span></div></section>
      <section className="event-section"><div className="section-heading"><div><h2>Execution events</h2><p>{demoMode ? `${events.length} sample events` : eventsLoading && !liveEvents ? 'Waiting for API events…' : `${events.length} events returned by API`}</p></div><span className={`status-pill status-${run.status}`}><i />{run.status}</span></div>
        {!demoMode && eventsLoading && !liveEvents && <div className="loading-rows"><span /><span /><span /></div>}
        {events.length ? <div className="event-list" aria-live="polite">{events.slice(0, visibleCount).map((event) => <article className="event-item" id={`event-${event.id}`} key={event.id}><span className={`event-marker event-marker-${event.status}`}>{event.status === 'passed' ? <CircleCheck size={15} /> : event.status === 'error' ? <CircleAlert size={15} /> : event.status === 'flagged' ? <TriangleAlert size={15} /> : <LoaderCircle className="spinner" size={15} />}</span><div className="event-main"><div className="event-heading"><div><span className="event-category">{safeTextPreview(event.category, 120)}</span><h3>{safeTextPreview(event.title, 300)}</h3></div><span className={`event-status event-status-${event.status}`}>{event.status}</span></div><p>{safeTextPreview(event.detail || 'No event detail was included in the API response.')}</p><div className="event-meta"><span>{dateLabel(event.timestamp)}</span>{event.scenario_id && <span>Scenario <code>{event.scenario_id}</code></span>}{event.test_case_id && <span>Case <code>{event.test_case_id}</code></span>}{event.duration_ms != null && <span>{event.duration_ms.toLocaleString()} ms</span>}{event.severity && <span className={`severity-tag severity-${event.severity}`}>{event.severity}</span>}</div>{event.error && <div className="event-error"><CircleAlert size={13} /><span>{safeTextPreview(event.error, 800)}</span></div>}<details className="event-details"><summary>Inspect captured evidence</summary><div className="event-evidence-grid"><EvidenceBlock label="Request" value={event.request} /><EvidenceBlock label="Observed response" value={event.response} />{event.expected_behavior && <div className="event-text-evidence"><h4>Expected behavior</h4><p>{safeTextPreview(event.expected_behavior)}</p></div>}<EvidenceBlock label="Recorded tool calls" value={event.tool_calls} /></div></details></div></article>)}</div> : !eventsLoading && !eventsError && <div className="empty-state event-empty"><span className="empty-icon"><Clock3 size={19} /></span><h3>No events returned</h3><p>{demoMode ? 'This fixture has no event rows for the selected run.' : 'The API returned no execution events for this run.'}</p></div>}
        {events.length > visibleCount && <button className="button button-quiet load-more-events" type="button" onClick={() => setVisibleCount((count) => count + 10)}>Load {Math.min(10, events.length - visibleCount)} more events<ArrowRight size={14} /></button>}
      </section>
      <div className="report-provenance"><ShieldCheckIcon /><span>{demoMode ? 'DEMO DATA — timeline is a labeled fixture.' : 'Live timeline — run and event data returned by the configured API.'}</span></div>
    </>}
  </div>
}

function ShieldCheckIcon() { return <CircleCheck size={14} aria-hidden="true" /> }
