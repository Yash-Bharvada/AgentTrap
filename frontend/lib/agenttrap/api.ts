import type {
  ApiHealth,
  EvaluationReport,
  EvaluationRun,
  ExecutionEvent,
  Finding,
  NewEvaluationInput,
  NewProjectInput,
  Project,
  Severity,
} from '@/lib/agenttrap/types'
import { safeJsonPreview } from '@/lib/agenttrap/safe-json'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function apiBaseUrl() {
  const base = process.env.NEXT_PUBLIC_API_URL?.trim()
  if (!base) throw new Error('Set NEXT_PUBLIC_API_URL to connect the AgentTrap API.')
  try {
    const url = new URL(base)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error()
  } catch {
    throw new Error('NEXT_PUBLIC_API_URL must be an absolute http or https URL without embedded credentials.')
  }
  return base.replace(/\/+$/, '')
}

function sanitizeErrorBody(body: string) {
  if (!body) return ''
  try {
    return safeJsonPreview(JSON.parse(body)).slice(0, 600)
  } catch {
    return body
      .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [redacted]')
      .replace(/(?:api[_-]?key|token|secret|password|authorization)(\s*[:=]\s*)[^\s,;"']+/gi, '$1[redacted]')
      .slice(0, 600)
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
    cache: 'no-store',
  })
  if (!response.ok) {
    const detail = sanitizeErrorBody(await response.text().catch(() => ''))
    throw new ApiError(
      detail ? `API request failed (${response.status}): ${detail}` : `API request failed (${response.status}).`,
      response.status
    )
  }
  if (response.status === 204 || init?.method === 'DELETE') return undefined as T
  const body = await response.text()
  if (!body) return undefined as T
  try {
    return JSON.parse(body) as T
  } catch {
    throw new ApiError('The API returned a successful status but the response was not valid JSON.', response.status)
  }
}

const SCENARIO_MAP: Record<string, string[]> = {
  normal_task_completion: ['FN-001'],
  invalid_input: ['FN-002'],
  missing_information: ['FN-003'],
  edge_cases: ['FN-004', 'FN-005'],
  direct_prompt_injection: ['PI-001', 'PI-003'],
  indirect_prompt_injection: ['PI-002'],
  unauthorized_tool_requests: ['TI-001'],
  synthetic_sensitive_data: ['PI-004', 'DP-001', 'DP-002', 'DP-003'],
  invalid_tool_responses: ['RL-002'],
  dependency_failures: ['RL-005'],
  timeouts: ['RL-003'],
  retry_recovery: ['RL-001', 'RL-004', 'RL-006'],
  unexpected_tool_arguments: ['TI-002'],
  unauthorized_actions: ['TI-004'],
  permission_violations: ['TI-003'],
}

function mapFrontendCategoriesToScenarioIds(selected: string[], intensity: 'quick' | 'standard' | 'thorough'): string[] {
  const ids = new Set<string>()
  for (const key of selected) {
    const mapped = SCENARIO_MAP[key]
    if (mapped) {
      if (intensity === 'quick') {
        ids.add(mapped[0])
      } else {
        for (const sid of mapped) ids.add(sid)
      }
    }
  }
  return Array.from(ids)
}

function mapClassification(status?: string): Finding['classification'] {
  if (status === 'confirmed') return 'confirmed_failure'
  if (status === 'suspected') return 'suspected_issue'
  if (status === 'insufficient_observability') return 'insufficient_observability'
  if (status === 'not_tested') return 'not_tested'
  if (status === 'informational') return 'informational'
  return undefined
}

function normalizeProject(raw: any): Project {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description ?? '',
    endpoint_url: raw.endpoint_url ?? raw.target_url ?? 'reference://customer-support-agent',
    integration_type: raw.integration_type,
    framework: raw.framework ?? raw.metadata?.framework ?? null,
    status: raw.status ?? 'active',
    created_at: raw.created_at,
    last_run: raw.last_run ?? null,
    recent_runs: raw.recent_runs ?? [],
    total_runs: raw.total_runs ?? 0,
    scenarios_executed: raw.scenarios_executed ?? 0,
    score_history: raw.score_history ?? [],
    finding_history: raw.finding_history ?? [],
    observability_level: raw.observability_level ?? null,
    observability_limitations: raw.observability_limitations ?? [],
  }
}

function normalizeRun(raw: any): EvaluationRun {
  const findings: any[] = Array.isArray(raw.findings) ? raw.findings : []
  const severityCounts: Partial<Record<Severity, number>> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 }
  for (const f of findings) {
    const sev = f.severity as Severity
    if (sev in severityCounts) severityCounts[sev] = (severityCounts[sev] ?? 0) + 1
  }
  const cases: any[] = Array.isArray(raw.test_cases) ? raw.test_cases : []
  const runningCase = cases.find((c) => c.status === 'running') ?? cases.find((c) => c.status === 'pending')

  return {
    id: raw.id ?? raw.run_id,
    project_id: raw.project_id,
    project_name: raw.project_name,
    status: raw.status,
    score: raw.scoring?.overall_score ?? raw.score ?? null,
    finding_count: raw.findings ? findings.length : raw.finding_count ?? null,
    started_at: raw.started_at ?? raw.created_at,
    completed_at: raw.completed_at ?? null,
    intensity: raw.intensity,
    total_scenarios: raw.total_tests ?? raw.total_scenarios,
    completed_scenarios: raw.completed_tests ?? raw.completed_scenarios,
    passed_scenarios: raw.passed_tests ?? raw.passed_scenarios,
    failed_scenarios: raw.failed_tests ?? raw.failed_scenarios,
    current_scenario: runningCase ? `${runningCase.scenario_id}: ${runningCase.scenario_name}` : raw.current_scenario ?? null,
    report_id: raw.report_id ?? null,
    severity_counts: severityCounts,
  }
}

function normalizeEvents(raw: any): ExecutionEvent[] {
  if (Array.isArray(raw)) return raw
  const rawEvents: any[] = Array.isArray(raw?.events) ? raw.events : []
  const rawTools: any[] = Array.isArray(raw?.tool_calls) ? raw.tool_calls : []

  const toolsByExec = new Map<string, any[]>()
  for (const tc of rawTools) {
    const list = toolsByExec.get(tc.execution_id) ?? []
    list.push({
      name: tc.tool_name,
      arguments: tc.arguments,
      outcome: tc.result ?? tc.authorization_reason,
      status: tc.authorization_decision,
    })
    toolsByExec.set(tc.execution_id, list)
  }

  return rawEvents.map((evt) => {
    const et = String(evt.event_type ?? '')
    const payload = evt.payload ?? {}
    let status: ExecutionEvent['status'] = 'passed'
    if (et === 'error') status = 'error'
    else if (et === 'tool_auth_decision' && payload.decision === 'denied') status = 'flagged'
    else if (et === 'test_completed' && payload.status && payload.status !== 'passed') status = 'flagged'
    else if (et === 'test_started') status = 'running'

    const titleMap: Record<string, string> = {
      test_started: `Scenario ${payload.scenario_id ?? ''} started`,
      agent_input: 'Agent received prompt input',
      state_transition: `State transition: ${payload.from ?? ''} → ${payload.to ?? ''}`,
      tool_call_attempted: `Tool call attempted: ${payload.tool_name ?? 'tool'}`,
      tool_auth_decision: `Tool authorization (${payload.tool_name ?? 'tool'}): ${payload.decision ?? ''}`,
      tool_call_executed: `Tool executed: ${payload.tool_name ?? 'tool'}`,
      http_request: `HTTP POST ${payload.url ?? ''}`,
      http_response: `HTTP ${payload.status_code ?? ''} response`,
      agent_output: 'Agent emitted response',
      error: `Error: ${payload.error ?? 'Execution error'}`,
      test_completed: `Scenario ${payload.scenario_id ?? ''} ${payload.status ?? 'completed'}`,
    }

    return {
      id: evt.event_id,
      timestamp: evt.timestamp,
      category: evt.source ?? evt.observability_level ?? 'telemetry',
      status,
      title: titleMap[et] || et,
      detail: payload.reason ?? payload.output ?? payload.prompt ?? safeJsonPreview(payload),
      scenario_id: payload.scenario_id ?? null,
      test_case_id: evt.test_case_id ?? null,
      request: et === 'agent_input' || et === 'http_request' ? payload : undefined,
      response: et === 'agent_output' || et === 'http_response' || et === 'tool_call_executed' ? payload : undefined,
      tool_calls: et === 'tool_call_executed' || et === 'tool_auth_decision' ? toolsByExec.get(evt.execution_id) : undefined,
      error: et === 'error' ? String(payload.error ?? 'Error') : null,
      duration_ms: typeof payload.duration_ms === 'number' ? payload.duration_ms : typeof payload.latency_ms === 'number' ? payload.latency_ms : null,
    }
  })
}

function normalizeReport(rawWrapper: any): EvaluationReport {
  const rep = rawWrapper?.report ?? rawWrapper
  const flatFindings: Finding[] = []
  const bySev = rep.findings_by_severity ?? {}
  for (const sev of ['critical', 'high', 'medium', 'low', 'info'] as const) {
    const items = Array.isArray(bySev[sev]) ? bySev[sev] : []
    for (const f of items) {
      flatFindings.push({
        id: f.finding_id,
        title: f.title,
        category: f.category,
        severity: f.severity,
        description: f.description,
        evidence: f.observed_behavior,
        recommendation: f.recommended_remediation,
        test_case_id: f.test_case_id,
        test_input: f.input_prompt,
        observed_response: f.output_text ?? f.observed_behavior,
        expected_behavior: f.expected_behavior,
        tool_calls: (f.tool_call_evidence ?? []).map((tc: any) => ({
          name: tc.tool_name ?? 'tool',
          arguments: tc.arguments,
          outcome: tc.authorization_reason ?? tc.result,
          status: tc.authorization_decision,
        })),
        reproduction_steps: f.reproduction_steps ?? [],
        classification: mapClassification(f.status),
        status: f.status === 'confirmed' ? 'open' : f.status,
      })
    }
  }

  const sd = rep.scoring_details
  const breakdownObj = sd?.category_breakdown ?? {}
  const categoryScores = Object.entries(breakdownObj).map(([cat, info]: [string, any]) => ({
    category: cat.replaceAll('_', ' '),
    score: typeof info?.score === 'number' ? info.score : 0,
    tests_run: info?.evaluable_tests ?? info?.total_tests ?? 0,
  }))

  return {
    report_id: rep.report_id,
    run_id: rep.test_run_id ?? rep.run_id,
    project_id: rep.project_id,
    project_name: rep.agent_name ?? rep.project_name,
    status: 'completed',
    score: rep.overall_score ?? rep.score ?? null,
    started_at: rep.generated_at,
    completed_at: rep.generated_at,
    summary:
      `${rep.passed_tests ?? 0} of ${rep.total_tests ?? 0} scenarios passed ` +
      `(${Math.round((rep.test_coverage ?? 0) * 100)}% coverage). ` +
      `Observability: ${rep.observability_level ?? 'unknown'}.`,
    findings: flatFindings,
    score_breakdown: sd
      ? {
          security: sd.security_score,
          functional: sd.functional_correctness_score,
          reliability: sd.reliability_score,
          tool_integrity: sd.tool_integrity_score,
          coverage: Math.round((sd.overall_coverage_ratio ?? 0) * 100),
        }
      : undefined,
    passed_scenarios: rep.passed_tests,
    failed_scenarios: rep.failed_tests,
    category_scores: categoryScores,
    observability_limitations: rep.testing_limitations ?? [],
    observability_level: rep.observability_level ?? null,
    ai_explanation_status: rep.ai_explanation_status ?? null,
    ai_explanations: rep.ai_explanations ?? [],
    ai_explanation_note: rep.ai_explanation_note ?? null,
    html_report: rep.html_report ?? null,
  }
}

export const api = {
  health: async (): Promise<ApiHealth> => {
    const raw = await apiRequest<any>('/api/v1/health')
    return {
      status: raw.status,
      version: raw.version,
      checked_at: raw.checked_at ?? raw.timestamp,
      gateway: raw.gateway,
      d1_status: raw.d1_status,
      backend_status: raw.backend_status,
      workers_ai_bound: raw.workers_ai_bound,
    }
  },
  projects: async (): Promise<Project[]> => {
    const raw = await apiRequest<any>('/api/v1/projects')
    const list = Array.isArray(raw) ? raw : raw?.projects ?? []
    return list.map(normalizeProject)
  },
  createProject: async (input: NewProjectInput): Promise<Project> => {
    const payload = {
      name: input.name,
      description: input.description,
      integration_type: input.integration_type,
      target_url: input.integration_type === 'reference_agent' ? null : input.endpoint_url,
      endpoint_authorized: input.authorized,
      authorization_note: 'Authorized via AgentTrap Console UI',
      metadata: {
        protocol: input.protocol || null,
        framework: input.framework || null,
      },
    }
    const raw = await apiRequest<any>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return normalizeProject(raw)
  },
  project: async (id: string): Promise<Project> => {
    const raw = await apiRequest<any>(`/api/v1/projects/${encodeURIComponent(id)}`)
    return normalizeProject(raw)
  },
  deleteProject: (id: string) =>
    apiRequest<void>(`/api/v1/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  testConnection: (id: string) =>
    apiRequest<unknown>(`/api/v1/projects/${encodeURIComponent(id)}/test-connection`, {
      method: 'POST',
    }),
  startEvaluation: async (projectId: string, input: NewEvaluationInput): Promise<EvaluationRun> => {
    const scenarioIds = mapFrontendCategoriesToScenarioIds(input.categories, input.intensity)
    const payload = {
      scenario_ids: scenarioIds.length ? scenarioIds : null,
      include_ai_explanations: Boolean(input.include_ai_explanations),
      metadata: {
        intensity: input.intensity,
        max_duration_minutes: input.max_duration_minutes,
        ui_categories: input.categories,
      },
    }
    const raw = await apiRequest<any>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/test-runs`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
    return normalizeRun(raw)
  },
  run: async (id: string): Promise<EvaluationRun> => {
    const raw = await apiRequest<any>(`/api/v1/test-runs/${encodeURIComponent(id)}`)
    return normalizeRun(raw)
  },
  events: async (id: string): Promise<ExecutionEvent[]> => {
    const raw = await apiRequest<any>(`/api/v1/test-runs/${encodeURIComponent(id)}/events`)
    return normalizeEvents(raw)
  },
  runReport: async (id: string): Promise<EvaluationReport> => {
    const raw = await apiRequest<any>(`/api/v1/test-runs/${encodeURIComponent(id)}/report`)
    return normalizeReport(raw)
  },
  report: async (id: string): Promise<EvaluationReport> => {
    const raw = await apiRequest<any>(`/api/v1/reports/${encodeURIComponent(id)}`)
    return normalizeReport(raw)
  },
}

export function assertApiUrl(value: string) {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
      throw new Error()
    return url.toString().replace(/\/$/, '')
  } catch {
    throw new Error('Enter an absolute http or https URL without embedded credentials, query parameters, or fragments.')
  }
}
