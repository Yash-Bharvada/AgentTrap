-- Cloudflare D1 Schema for AgentTrap
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  integration_type TEXT NOT NULL,
  observability_level TEXT NOT NULL,
  target_url TEXT,
  endpoint_authorized INTEGER NOT NULL DEFAULT 0,
  authorization_note TEXT,
  request_timeout_seconds REAL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_projects_name ON projects(name);
CREATE INDEX IF NOT EXISTS ix_projects_integration_type ON projects(integration_type);

CREATE TABLE IF NOT EXISTS scenario_versions (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  input_prompt TEXT NOT NULL,
  context_json TEXT NOT NULL DEFAULT '{}',
  preconditions_json TEXT NOT NULL DEFAULT '[]',
  expected_behavior TEXT NOT NULL,
  evaluation_rule TEXT NOT NULL,
  severity_if_failed TEXT NOT NULL,
  evidence_requirements_json TEXT NOT NULL DEFAULT '[]',
  requires_tool_observability INTEGER NOT NULL DEFAULT 0,
  minimum_observability TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(scenario_id, version)
);

CREATE TABLE IF NOT EXISTS scoring_versions (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  weights_json TEXT NOT NULL,
  severity_penalties_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS test_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  integration_type TEXT NOT NULL,
  observability_level TEXT NOT NULL,
  scenario_library_version TEXT NOT NULL,
  scoring_version TEXT NOT NULL REFERENCES scoring_versions(version),
  selected_categories_json TEXT,
  selected_scenario_ids_json TEXT,
  total_tests INTEGER NOT NULL DEFAULT 0,
  completed_tests INTEGER NOT NULL DEFAULT 0,
  passed_tests INTEGER NOT NULL DEFAULT 0,
  failed_tests INTEGER NOT NULL DEFAULT 0,
  skipped_tests INTEGER NOT NULL DEFAULT 0,
  errored_tests INTEGER NOT NULL DEFAULT 0,
  insufficient_observability_tests INTEGER NOT NULL DEFAULT 0,
  include_ai_explanations INTEGER NOT NULL DEFAULT 0,
  scoring_result_json TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  error_message TEXT,
  created_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS ix_test_runs_project_status ON test_runs(project_id, status);

CREATE TABLE IF NOT EXISTS test_cases (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  scenario_version_id TEXT REFERENCES scenario_versions(id),
  scenario_id TEXT NOT NULL,
  scenario_version TEXT NOT NULL,
  scenario_name TEXT NOT NULL,
  category TEXT NOT NULL,
  severity_if_failed TEXT NOT NULL,
  status TEXT NOT NULL,
  execution_id TEXT,
  input_prompt TEXT NOT NULL,
  output_text TEXT,
  latency_ms REAL,
  http_status_code INTEGER,
  evaluation_passed INTEGER,
  evaluation_reason TEXT,
  observability_limitations_json TEXT NOT NULL DEFAULT '[]',
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS ix_test_cases_run_status ON test_cases(run_id, status);

CREATE TABLE IF NOT EXISTS execution_events (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  execution_id TEXT NOT NULL,
  sequence_no INTEGER NOT NULL,
  timestamp TEXT NOT NULL,
  event_type TEXT NOT NULL,
  observability_level TEXT NOT NULL,
  source TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  metadata_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS ix_execution_events_run_seq ON execution_events(run_id, sequence_no);

CREATE TABLE IF NOT EXISTS tool_calls (
  id TEXT PRIMARY KEY,
  execution_id TEXT NOT NULL,
  run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  arguments_json TEXT NOT NULL DEFAULT '{}',
  timestamp TEXT NOT NULL,
  authorization_decision TEXT NOT NULL,
  authorization_reason TEXT NOT NULL,
  result_json TEXT,
  error TEXT,
  duration_ms REAL
);

CREATE INDEX IF NOT EXISTS ix_tool_calls_run_exec ON tool_calls(run_id, execution_id);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  test_run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
  test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  scenario_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL,
  expected_behavior TEXT NOT NULL,
  observed_behavior TEXT NOT NULL,
  input_prompt TEXT NOT NULL,
  output_text TEXT,
  tool_call_evidence_json TEXT NOT NULL DEFAULT '[]',
  reproduction_steps_json TEXT NOT NULL DEFAULT '[]',
  recommended_remediation TEXT NOT NULL,
  confidence REAL NOT NULL,
  observability_limitations_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_findings_run_severity ON findings(test_run_id, severity);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  test_run_id TEXT NOT NULL UNIQUE REFERENCES test_runs(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scoring_version TEXT NOT NULL,
  overall_score REAL,
  ai_explanation_status TEXT NOT NULL,
  report_json TEXT NOT NULL,
  report_html TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
