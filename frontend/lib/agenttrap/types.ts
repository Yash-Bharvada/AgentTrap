export type ProjectStatus = string
export type EvaluationStatus = string
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info'

export type Project = {
  id: string
  name: string
  description?: string | null
  endpoint_url: string
  integration_type: string
  framework?: string | null
  status: ProjectStatus
  created_at: string
  last_run?: EvaluationRun | null
  recent_runs?: EvaluationRun[]
  total_runs?: number | null
  scenarios_executed?: number | null
  score_history?: Array<{ recorded_at: string; score: number }>
  finding_history?: Finding[]
  observability_level?: string | null
  observability_limitations?: string[]
}

export type EvaluationRun = {
  id: string
  project_id: string
  project_name?: string
  status: EvaluationStatus
  score?: number | null
  finding_count?: number | null
  started_at: string
  completed_at?: string | null
  selected_categories?: string[]
  intensity?: 'quick' | 'standard' | 'thorough'
  total_scenarios?: number
  completed_scenarios?: number
  passed_scenarios?: number
  failed_scenarios?: number
  current_scenario?: string | null
  report_id?: string | null
  summary?: string | null
  severity_counts?: Partial<Record<Severity, number>>
}

export type ExecutionEvent = {
  id: string
  timestamp: string
  category: string
  status: 'passed' | 'flagged' | 'error' | 'running'
  title: string
  detail?: string | null
  severity?: Severity | null
  scenario_id?: string | null
  test_case_id?: string | null
  request?: unknown
  response?: unknown
  expected_behavior?: string | null
  tool_calls?: Array<{ name: string; arguments?: unknown; outcome?: unknown; status?: string }>
  error?: string | null
  duration_ms?: number | null
}

export type Finding = {
  id: string
  title: string
  category: string
  severity: Severity
  description: string
  evidence?: string | null
  recommendation?: string | null
  test_case_id?: string | null
  event_id?: string | null
  test_input?: unknown
  observed_response?: unknown
  expected_behavior?: string | null
  tool_calls?: Array<{ name: string; arguments?: unknown; outcome?: unknown; status?: string }>
  reproduction_steps?: string[]
  root_cause?: string | null
  classification?: 'confirmed_failure' | 'suspected_issue' | 'informational' | 'not_tested' | 'insufficient_observability'
  status?: string
}

export type AIExplanationEntry = {
  finding_ids: string[]
  summary: string
  risk_explanation: string
  suggested_remediation: string
  model: string
  generated_at: string
}

export type EvaluationReport = {
  report_id?: string
  run_id: string
  project_id: string
  project_name?: string
  status: EvaluationStatus
  score?: number | null
  started_at: string
  completed_at?: string | null
  summary?: string | null
  findings?: Finding[]
  score_breakdown?: {
    security?: number | null
    functional?: number | null
    reliability?: number | null
    tool_integrity?: number | null
    coverage?: number | null
  }
  passed_scenarios?: number
  failed_scenarios?: number
  category_scores?: Array<{ category: string; score: number; tests_run: number }>
  observability_limitations?: string[]
  observability_level?: string | null
  ai_explanation_status?: string | null
  ai_explanations?: AIExplanationEntry[]
  ai_explanation_note?: string | null
  html_report?: string | null
}

export type ApiHealth = {
  status: string
  version?: string
  checked_at?: string
  gateway?: string
  d1_status?: string
  backend_status?: string
  workers_ai_bound?: boolean
}

export type NewProjectInput = {
  name: string
  description: string
  endpoint_url?: string | null
  integration_type: 'reference_agent' | 'http' | 'instrumented_http'
  protocol?: string
  framework?: string
  authorized: true
}

export type NewEvaluationInput = {
  categories: string[]
  intensity: 'quick' | 'standard' | 'thorough'
  max_duration_minutes: number
  include_ai_explanations?: boolean
  authorized: true
}
