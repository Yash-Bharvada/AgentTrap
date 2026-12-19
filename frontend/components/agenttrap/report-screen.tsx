'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Download, FileCode2, FileText, ShieldCheck, Sparkles } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  CollapsibleEvidence,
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
  ToolCallInspector,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoReports } from '@/lib/agenttrap/demo-data'
import type { EvaluationReport, Severity } from '@/lib/agenttrap/types'

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function ReportViewer({ mode }: { mode: 'byRun' | 'byReport' }) {
  const params = useParams<{ id: string }>()
  const id = params?.id ?? ''
  const { demoMode } = useDemoMode()

  const [report, setReport] = useState<EvaluationReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all')

  useEffect(() => {
    let active = true
    setLoading(true)

    if (demoMode) {
      const match =
        mode === 'byRun'
          ? demoReports.find((r) => r.run_id === id) ?? demoReports[0]
          : demoReports.find((r) => r.report_id === id) ?? demoReports[0]
      setReport(match)
      setError(null)
      setLoading(false)
      return
    }

    const fetcher = mode === 'byRun' ? api.runReport(id) : api.report(id)
    fetcher
      .then((data) => {
        if (!active) return
        setReport(data)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setReport(null)
        setError(err instanceof ApiError ? err.message : 'Unable to load evaluation report.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [demoMode, id, mode])

  const allFindings = report?.findings ?? []

  const filteredFindings = useMemo(() => {
    if (severityFilter === 'all') return allFindings
    return allFindings.filter((f) => f.severity === severityFilter)
  }, [allFindings, severityFilter])

  if (loading) return <SkeletonRows rows={6} />

  if (error || !report) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Report unavailable"
          description={error || 'The requested evaluation report could not be loaded.'}
          actions={<SecondaryLink href="/reports">All reports</SecondaryLink>}
        />
        <EmptyState
          icon={<FileText className="size-5" />}
          title="Report not found"
          description={error || 'Check whether the evaluation run has finished generating its report.'}
          action={<PrimaryLink href="/reports">Browse reports</PrimaryLink>}
        />
      </div>
    )
  }

  const categoryData =
    report.category_scores && report.category_scores.length > 0
      ? report.category_scores.map((c) => ({
          name: c.category,
          score: c.score,
          tests: c.tests_run,
        }))
      : report.score_breakdown
        ? [
            { name: 'Security', score: report.score_breakdown.security ?? 0, tests: 0 },
            { name: 'Functional', score: report.score_breakdown.functional ?? 0, tests: 0 },
            { name: 'Reliability', score: report.score_breakdown.reliability ?? 0, tests: 0 },
            { name: 'Tool integrity', score: report.score_breakdown.tool_integrity ?? 0, tests: 0 },
          ]
        : []

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Evaluation report · ${report.project_name || report.project_id}`}
        description={report.summary || 'Deterministic scorecards and recorded execution evidence.'}
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `agenttrap-${report.report_id}.json`,
                  JSON.stringify(report, null, 2),
                  'application/json',
                )
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-3.5 py-2 font-mono text-xs font-medium text-[#eef3f9] hover:border-[#3d5675] hover:bg-[#1a2636]"
            >
              <Download className="size-4 text-[#22d3ee]" />
              JSON
            </button>
            {report.html_report && (
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `agenttrap-${report.report_id}.html`,
                    report.html_report || '',
                    'text/html',
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-3.5 py-2 font-mono text-xs font-medium text-[#eef3f9] hover:border-[#3d5675] hover:bg-[#1a2636]"
              >
                <FileCode2 className="size-4 text-[#22d3ee]" />
                HTML
              </button>
            )}
            <SecondaryLink href={`/tests/${report.run_id}`}>Live trace</SecondaryLink>
          </>
        }
      />

      <MetricStrip
        items={[
          {
            label: 'Overall Score',
            value: typeof report.score === 'number' ? `${report.score}/100` : '—',
            tone:
              typeof report.score === 'number'
                ? report.score >= 85
                  ? 'pass'
                  : report.score >= 65
                    ? 'warn'
                    : 'critical'
                : 'default',
            hint: 'Deterministic scoring v1.0.0',
          },
          {
            label: 'Scenarios Passed',
            value: `${report.passed_scenarios ?? 0}`,
            tone: 'pass',
            hint: `${report.failed_scenarios ?? 0} failed / flagged`,
          },
          {
            label: 'Findings Recorded',
            value: allFindings.length,
            tone: allFindings.length > 0 ? 'warn' : 'pass',
            hint: 'Linked to execution traces',
          },
          {
            label: 'Generated',
            value: formatUtcDate(report.completed_at || report.started_at),
            tone: 'cyan',
            hint: `Report ${report.report_id}`,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel
          title="Category score breakdown"
          subtitle="Deterministic sub-scores calculated only from evaluable scenario evidence."
          className="lg:col-span-7"
        >
          {categoryData.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#6f8299]">
              No category sub-scores available for this report.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#1e2b3c" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#98a8bc"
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
                  <Bar dataKey="score" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title="Observability & scope disclosure"
          subtitle="Testing boundaries preserved in this report."
          actions={<ObservabilityPill level={report.observability_level || undefined} />}
          className="lg:col-span-5"
        >
          <div className="space-y-4 text-xs leading-6">
            {report.score_breakdown && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-2.5">
                  <span className="text-[#6f8299]">Security</span>
                  <p className={`font-mono text-base font-semibold ${scoreToneClass(report.score_breakdown.security)}`}>
                    {report.score_breakdown.security}
                  </p>
                </div>
                <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-2.5">
                  <span className="text-[#6f8299]">Tool integrity</span>
                  <p className={`font-mono text-base font-semibold ${scoreToneClass(report.score_breakdown.tool_integrity)}`}>
                    {report.score_breakdown.tool_integrity}
                  </p>
                </div>
                <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-2.5">
                  <span className="text-[#6f8299]">Functional</span>
                  <p className={`font-mono text-base font-semibold ${scoreToneClass(report.score_breakdown.functional)}`}>
                    {report.score_breakdown.functional}
                  </p>
                </div>
                <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-2.5">
                  <span className="text-[#6f8299]">Scenario coverage</span>
                  <p className="font-mono text-base font-semibold text-[#22d3ee]">
                    {report.score_breakdown.coverage}%
                  </p>
                </div>
              </div>
            )}

            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Testing limitations
              </p>
              {report.observability_limitations && report.observability_limitations.length > 0 ? (
                <ul className="mt-1.5 space-y-1 text-[#98a8bc]">
                  {report.observability_limitations.map((lim) => (
                    <li key={lim}>• {lim}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#6f8299]">No additional observability limits reported.</p>
              )}
            </div>

            <div className="pt-1">
              <Link
                href={`/agents/${report.project_id}`}
                className="font-mono text-xs text-[#22d3ee] hover:underline"
              >
                Inspect agent configuration →
              </Link>
            </div>
          </div>
        </Panel>
      </div>

      {(report.ai_explanation_status ||
        (report.ai_explanations && report.ai_explanations.length > 0)) && (
        <Panel
          title="Workers AI evidence explanations"
          subtitle="Optional narrative remediation referencing persisted finding IDs only."
          actions={
            <StatusBadge
              status={
                report.ai_explanation_status === 'generated' ? 'ok' : 'info'
              }
              label={`AI status: ${report.ai_explanation_status || 'unavailable'}`}
            />
          }
        >
          {report.ai_explanation_note && (
            <div className="mb-4">
              <NoticeBanner tone="info">{report.ai_explanation_note}</NoticeBanner>
            </div>
          )}

          {report.ai_explanations && report.ai_explanations.length > 0 ? (
            <div className="space-y-3">
              {report.ai_explanations.map((item, idx) => (
                <div
                  key={`${item.finding_ids.join('-')}-${idx}`}
                  className="rounded-md border border-[#1e2b3c] bg-[#080c12] p-4 text-xs leading-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#22d3ee]">
                      <Sparkles className="size-3.5" />
                      Findings: {item.finding_ids.join(', ') || 'Summary'}
                    </span>
                    <span className="font-mono text-[11px] text-[#6f8299]">
                      Model: {item.model} · {formatUtcDate(item.generated_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-[#eef3f9]">{item.summary}</p>
                  <p className="mt-1.5 text-[#98a8bc]">
                    <span className="font-semibold text-[#cbd5e1]">Risk: </span>
                    {item.risk_explanation}
                  </p>
                  <p className="mt-1 text-[#98a8bc]">
                    <span className="font-semibold text-[#cbd5e1]">Suggested fix: </span>
                    {item.suggested_remediation}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#98a8bc]">
              Deterministic report complete. Enable Workers AI explanations when launching a run to include optional remediation narratives.
            </p>
          )}
        </Panel>
      )}

      <Panel
        title="Evidence-linked findings"
        subtitle="Every finding cites actual scenario inputs, observed replies, and tool-authorization evidence."
        actions={
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter findings by severity">
            {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                aria-pressed={severityFilter === sev}
                className={`min-h-[36px] rounded border px-2.5 py-1 font-mono text-xs capitalize transition-colors ${
                  severityFilter === sev
                    ? 'border-[#22d3ee]/50 bg-[#22d3ee]/15 text-[#22d3ee]'
                    : 'border-[#2d4057] bg-[#141d29] text-[#98a8bc] hover:text-[#eef3f9]'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        }
        noPadding
      >
        {filteredFindings.length === 0 ? (
          <div className="flex items-center gap-3 p-6 text-sm text-emerald-300">
            <ShieldCheck className="size-5 shrink-0 text-emerald-400" />
            <span>
              {allFindings.length === 0
                ? 'Zero vulnerabilities or policy failures recorded in this evaluation run.'
                : 'No findings match the active severity filter.'}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-[#1e2b3c]">
            {filteredFindings.map((finding) => (
              <article key={finding.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={finding.severity} />
                      <span className="font-mono text-xs text-[#6f8299]">
                        {finding.id} · {finding.category}
                      </span>
                      {finding.test_case_id && (
                        <span className="font-mono text-xs text-[#22d3ee]">
                          {finding.test_case_id}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#eef3f9]">{finding.title}</h3>
                  </div>
                  <StatusBadge status={finding.classification || finding.status || 'open'} />
                </div>

                <p className="text-xs leading-6 text-[#cbd5e1]">{finding.description}</p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {finding.expected_behavior && (
                    <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-3 text-xs">
                      <p className="font-mono text-[11px] font-semibold uppercase text-emerald-300">
                        Expected behavior
                      </p>
                      <p className="mt-1 leading-5 text-[#cbd5e1]">{finding.expected_behavior}</p>
                    </div>
                  )}
                  <div className="rounded border border-[#1e2b3c] bg-[#080c12] p-3 text-xs">
                    <p className="font-mono text-[11px] font-semibold uppercase text-amber-300">
                      Observed evidence
                    </p>
                    <p className="mt-1 leading-5 text-[#cbd5e1]">
                      {finding.evidence || 'See redacted tool-call and payload traces below.'}
                    </p>
                  </div>
                </div>

                {finding.tool_calls && finding.tool_calls.length > 0 && (
                  <ToolCallInspector toolCalls={finding.tool_calls} />
                )}

                {finding.reproduction_steps && finding.reproduction_steps.length > 0 && (
                  <div className="rounded border border-[#1e2b3c] bg-[#0a0f16] p-3 text-xs">
                    <p className="font-mono text-[11px] font-semibold uppercase text-[#98a8bc]">
                      Reproduction steps
                    </p>
                    <ol className="mt-1.5 list-inside list-decimal space-y-1 text-[#cbd5e1]">
                      {finding.reproduction_steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="rounded border border-[#22d3ee]/25 bg-[#22d3ee]/6 p-3 text-xs leading-5 text-[#eef3f9]">
                  <span className="font-semibold text-[#22d3ee]">Recommended remediation: </span>
                  {finding.recommendation}
                </div>

                {(finding.test_input !== undefined || finding.observed_response !== undefined) && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {finding.test_input !== undefined && (
                      <CollapsibleEvidence label="Inspect test input" value={finding.test_input} />
                    )}
                    {finding.observed_response !== undefined && (
                      <CollapsibleEvidence
                        label="Inspect observed output"
                        value={finding.observed_response}
                      />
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

export function ReportScreen() {
  return <ReportViewer mode="byReport" />
}

export function RunReportScreen() {
  return <ReportViewer mode="byRun" />
}
