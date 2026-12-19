'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownToLine, ArrowLeft, ArrowRight, CircleAlert, FileText, Printer, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/agenttrap/api'
import { demoReports } from '@/lib/agenttrap/demo-data'
import { safeJsonPreview, safeTextPreview } from '@/lib/agenttrap/safe-json'
import type { EvaluationReport, Severity } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

const severityOrder: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
const verificationLabels = { confirmed_failure: 'Confirmed failure', suspected_issue: 'Suspected issue', informational: 'Informational', not_tested: 'Not tested', insufficient_observability: 'Insufficient observability' } as const
function dateLabel(value?: string | null) { if (!value) return 'Not reported'; const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function EvidenceBlock({ label, value }: { label: string; value: unknown }) { if (value == null) return null; return <div className="evidence-block"><h4>{label}</h4><pre>{safeJsonPreview(value)}</pre></div> }

export function ReportScreen() {
  const params = useParams<{ id: string }>()
  return <ReportView id={decodeURIComponent(params.id)} source="report" />
}

export function RunReportScreen() {
  const params = useParams<{ id: string }>()
  return <ReportView id={decodeURIComponent(params.id)} source="run" />
}

function ReportView({ id, source }: { id: string; source: 'report' | 'run' }) {
  const { demoMode } = useDemoMode()
  const fixture = demoReports.find((report) => source === 'run' ? report.run_id === id : report.report_id === id)
  const { data, error, isLoading, mutate } = useSWR<EvaluationReport>(demoMode ? null : `${source}:${id}`, () => source === 'run' ? api.runReport(id) : api.report(id), { revalidateOnFocus: false })
  const report = demoMode ? fixture : data
  const findingsAvailable = Array.isArray(report?.findings)
  const findings = useMemo(() => [...(report?.findings ?? [])].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]), [report?.findings])
  const severityCounts = useMemo(() => findings.reduce((counts, finding) => { counts[finding.severity] = (counts[finding.severity] ?? 0) + 1; return counts }, { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<Severity, number>), [findings])
  const classificationCounts = useMemo(() => findings.reduce((counts, finding) => { if (finding.classification && finding.classification in counts) counts[finding.classification] += 1; return counts }, { confirmed_failure: 0, suspected_issue: 0, informational: 0, not_tested: 0, insufficient_observability: 0 }), [findings])

  function downloadReport() {
    if (!report) return
    const blob = new Blob([safeJsonPreview(report)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `agenttrap-report-${report.report_id ?? report.run_id}.json`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function downloadHtml() {
    if (!report?.html_report) return
    const blob = new Blob([report.html_report], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `agenttrap-report-${report.report_id ?? report.run_id}.html`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <div className="report-screen">
    <Link href="/reports" className="back-link"><ArrowLeft size={14} />Back to reports</Link>
    <section className="page-heading report-heading"><div><h1>Evaluation report</h1><p>{safeTextPreview(report?.project_name ?? 'Report', 160)} <span className="crumb-slash">·</span> run <span className="run-id">{report?.run_id ?? id}</span></p></div>{report && <div className="report-actions"><button className="button button-quiet" type="button" onClick={downloadReport}><ArrowDownToLine size={15} />Download redacted JSON</button>{report.html_report && <button className="button button-quiet" type="button" onClick={downloadHtml}><ArrowDownToLine size={15} />Download HTML</button>}<button className="button button-quiet print-button" type="button" onClick={() => window.print()}><Printer size={15} />Print</button></div>}</section>
    {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>DEMO DATA — deterministic report fixture</strong><span>All scores, findings, and evidence below are illustrative and are not results from a live agent.</span></div></div>}
    {!demoMode && error && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load report</strong><span>{error.message}</span></div><button type="button" className="text-button" onClick={() => void mutate()}>Retry</button></div>}
    {!report && isLoading && <div className="empty-state"><span className="empty-icon"><FileText size={20} /></span><h3>Loading report</h3><p>Fetching report details and evidence from the API.</p></div>}
    {!report && (error || (demoMode && !fixture)) && <div className="empty-state"><span className="empty-icon"><CircleAlert size={20} /></span><h3>Report unavailable</h3><p>{demoMode ? 'This report is not part of the deterministic demo fixtures.' : 'The API did not return this report. No demo data was substituted.'}</p><Link href="/reports" className="button button-quiet">Return to reports</Link></div>}
    {report && <>
      <div className="report-overview"><div className="report-score"><span>Overall score</span><strong>{report.score == null ? '—' : report.score}<small>{report.score == null ? '' : '/100'}</small></strong><span className="report-run-state"><i />{report.status}</span></div><div className="report-summary"><div className="report-summary-title"><ShieldCheck size={16} /><strong>Run summary</strong></div><p>{safeTextPreview(report.summary || 'No summary was returned by the API.')}</p><div className="report-meta"><span>Started <strong>{dateLabel(report.started_at)}</strong></span><span>Completed <strong>{dateLabel(report.completed_at)}</strong></span></div><Link href={`/tests/${encodeURIComponent(report.run_id)}`} className="inline-link">Inspect run events<ArrowRight size={13} /></Link></div><div className="report-findings-total"><span>Findings</span><strong>{findingsAvailable ? findings.length.toString().padStart(2, '0') : '—'}</strong><small>{findingsAvailable ? `${findings.filter((finding) => finding.status === 'open').length} open for review` : 'Open count not reported'}</small></div></div>
      <div className="report-classification" aria-label="Finding classifications">{(['confirmed_failure', 'suspected_issue', 'informational', 'not_tested', 'insufficient_observability'] as const).map((key) => <div className="classification-count" key={key}><span>{verificationLabels[key]}</span><strong>{findingsAvailable ? classificationCounts[key] : '—'}</strong></div>)}</div>
      <div className="report-severity-row" aria-label="Findings by severity">{(['critical', 'high', 'medium', 'low'] as const).map((severity) => <div className={`severity-count severity-count-${severity}`} key={severity}><span>{severity}</span><strong>{findingsAvailable ? severityCounts[severity] : '—'}</strong></div>)}</div>
      <div className="report-grid"><section className="panel category-panel"><div className="panel-heading"><div><h2>Performance dimensions</h2><p>{demoMode ? 'Illustrative fixture scores' : 'Scores returned by the API'}</p></div></div>{report.score_breakdown ? <div className="dimension-grid">{(['security', 'functional', 'reliability', 'tool_integrity', 'coverage'] as const).map((key) => <div className="dimension-cell" key={key}><span>{key.replace('_', ' ')}</span><strong>{report.score_breakdown?.[key] == null ? 'Not reported' : `${report.score_breakdown[key]}/100`}</strong></div>)}</div> : <div className="chart-empty"><p>Dimension scores not reported</p><span>The API response did not include score breakdowns.</span></div>}{report.category_scores?.length ? <div className="category-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.category_scores} layout="vertical" margin={{ left: 4, right: 20, top: 9, bottom: 4 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-dim)', fontSize: 14 }} /><YAxis type="category" dataKey="category" width={125} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 14 }} /><Tooltip contentStyle={{ background: 'var(--surface-raised)', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--text-primary)' }} formatter={(value) => [`${value}/100`, 'Score']} /><Bar dataKey="score" fill="var(--cyan)" radius={[0, 3, 3, 0]} barSize={12} /></BarChart></ResponsiveContainer></div> : <div className="chart-empty"><p>Category scores not reported</p><span>The API response did not include per-category scores.</span></div>}{report.passed_scenarios != null || report.failed_scenarios != null ? <div className="scenario-totals"><span>Passed <strong>{report.passed_scenarios ?? 'Not reported'}</strong></span><span>Failed <strong>{report.failed_scenarios ?? 'Not reported'}</strong></span></div> : null}</section>
        <section className="finding-section"><div className="section-heading"><div><h2>Findings</h2><p>Classification, linked evidence, and next steps</p></div><span className="finding-count-chip">{findings.length} total</span></div>{!findingsAvailable ? <div className="empty-inline finding-empty"><CircleAlert size={20} /><p>Finding data not returned</p><span>The API response did not include a findings array. This is not equivalent to zero findings.</span></div> : findings.length ? <div className="finding-list">{findings.map((finding) => <article className="finding-item" key={finding.id}><div className="finding-topline"><span className="finding-id">{finding.id}</span><span className={`severity-tag severity-${finding.severity}`}>{finding.severity}</span><span className={`verification-tag verification-${finding.classification ?? 'unclassified'}`}>{finding.classification ? verificationLabels[finding.classification] : 'Not classified by API'}</span><span className="finding-category">{safeTextPreview(finding.category, 120)}</span></div><h3>{safeTextPreview(finding.title, 300)}</h3><p>{safeTextPreview(finding.description)}</p>{finding.expected_behavior && <div className="finding-context"><strong>Expected behavior</strong><p>{safeTextPreview(finding.expected_behavior)}</p></div>}{finding.test_case_id && <div className="finding-context"><strong>Test case</strong><code>{finding.test_case_id}</code></div>}{finding.event_id && <Link className="inline-link finding-event-link" href={`/tests/${encodeURIComponent(report.run_id)}#event-${encodeURIComponent(finding.event_id)}`}>View execution event {finding.event_id}<ArrowRight size={13} /></Link>}{finding.evidence && <div className="finding-evidence"><span>Evidence summary</span><p>{safeTextPreview(finding.evidence)}</p></div>}{finding.test_input != null && <EvidenceBlock label="Test input" value={finding.test_input} />}{finding.observed_response != null && <EvidenceBlock label="Observed response" value={finding.observed_response} />}{finding.tool_calls?.length ? <EvidenceBlock label="Recorded tool calls" value={finding.tool_calls} /> : null}{finding.reproduction_steps?.length ? <div className="finding-context"><strong>Reproduction steps</strong><ol>{finding.reproduction_steps.map((step, index) => <li key={`${finding.id}-step-${index}`}>{safeTextPreview(step)}</li>)}</ol></div> : null}{finding.root_cause && <div className="finding-context"><strong>Root cause</strong><p>{safeTextPreview(finding.root_cause)}</p></div>}{finding.recommendation && <div className="finding-recommendation"><ShieldCheck size={14} /><span><strong>Suggested remediation</strong><p>{safeTextPreview(finding.recommendation)}</p></span></div>}<div className="finding-status">Review status <strong>{finding.status}</strong></div></article>)}</div> : <div className="empty-inline finding-empty"><ShieldCheck size={20} /><p>No findings reported</p><span>{report.failed_scenarios === 0 ? 'The API reports zero failed scenarios for this run.' : 'The API returned an empty findings list.'}</span></div>}</section>
      </div>
      {report.observability_limitations?.length ? <section className="observability-limitations panel"><div className="panel-heading"><div><h2>Observability limitations</h2><p>Information unavailable to this evaluation</p></div></div><ul>{report.observability_limitations.map((item, index) => <li key={`limit-${index}`}>{safeTextPreview(item)}</li>)}</ul></section> : null}
      {report.ai_explanation_status && <section className="observability-limitations panel"><div className="panel-heading"><div><h2>Cloudflare Workers AI explanation ({report.ai_explanation_status})</h2><p>{safeTextPreview(report.ai_explanation_note || 'Evidence-bound explanation status')}</p></div></div>{report.ai_explanations?.length ? <div className="finding-list">{report.ai_explanations.map((exp, idx) => <article className="finding-item" key={`ai-${idx}`}><div className="finding-topline"><span className="finding-id">{exp.model}</span><span className="finding-category">Findings: {exp.finding_ids.join(', ')}</span></div><p>{safeTextPreview(exp.summary)}</p><p><strong>Risk:</strong> {safeTextPreview(exp.risk_explanation)}</p><p><strong>Remediation:</strong> {safeTextPreview(exp.suggested_remediation)}</p></article>)}</div> : null}</section>}
      <div className="report-provenance"><ShieldCheck size={14} /><span>{demoMode ? 'DEMO DATA — illustrative fixture, not connected to a real agent.' : 'Live report — values returned by the configured AgentTrap API.'}</span>{source === 'run' && report.report_id && <Link href={`/reports/${encodeURIComponent(report.report_id)}`} className="inline-link">Open by report ID<ArrowRight size={12} /></Link>}</div>
    </>}
  </div>
}
