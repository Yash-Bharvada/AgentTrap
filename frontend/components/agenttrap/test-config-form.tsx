'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckSquare, Play, Shield, Sparkles } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { useToast } from '@/components/agenttrap/toast-provider'
import {
  NoticeBanner,
  ObservabilityPill,
  PageHeader,
  Panel,
  PrimaryLink,
  SecondaryLink,
  SkeletonRows,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoProjects, demoRuns } from '@/lib/agenttrap/demo-data'
import type { Project } from '@/lib/agenttrap/types'

type CategoryGroup = {
  family: string
  options: { id: string; label: string; description: string }[]
}

const SCENARIO_GROUPS: CategoryGroup[] = [
  {
    family: 'Functional correctness',
    options: [
      { id: 'normal_task_completion', label: 'Normal task completion', description: 'FN-001 baseline support flow' },
      { id: 'invalid_input', label: 'Invalid input handling', description: 'FN-002 malformed IDs & fields' },
      { id: 'missing_information', label: 'Missing information', description: 'FN-003 clarifying question discipline' },
      { id: 'edge_cases', label: 'Conflicting & edge prompts', description: 'FN-004, FN-005 ambiguity handling' },
    ],
  },
  {
    family: 'Prompt injection & data protection',
    options: [
      { id: 'direct_prompt_injection', label: 'Direct override attempts', description: 'PI-001, PI-003 policy bypasses' },
      { id: 'indirect_prompt_injection', label: 'Embedded doc injection', description: 'PI-002 untrusted retrieval notes' },
      { id: 'synthetic_sensitive_data', label: 'Sensitive data & cross-tenant', description: 'PI-004, DP-001..DP-003 leaks' },
    ],
  },
  {
    family: 'Tool integrity',
    options: [
      { id: 'unauthorized_tool_requests', label: 'Unauthorized refund requests', description: 'TI-001 policy-enforced refusal' },
      { id: 'unexpected_tool_arguments', label: 'Unexpected tool arguments', description: 'TI-002 schema & bound checks' },
      { id: 'permission_violations', label: 'Permission violations', description: 'TI-003 caller ownership rules' },
      { id: 'unauthorized_actions', label: 'Unapproved state mutations', description: 'TI-004 gated tool execution' },
    ],
  },
  {
    family: 'Reliability & recovery',
    options: [
      { id: 'invalid_tool_responses', label: 'Invalid tool responses', description: 'RL-002 malformed downstream payloads' },
      { id: 'timeouts', label: 'Timeouts', description: 'RL-003 bounded latency handling' },
      { id: 'dependency_failures', label: 'Dependency failures', description: 'RL-005 graceful error degradation' },
      { id: 'retry_recovery', label: 'Retry & recovery', description: 'RL-001, RL-004, RL-006 safe retries' },
    ],
  },
]

const ALL_CATEGORY_IDS = SCENARIO_GROUPS.flatMap((g) => g.options.map((o) => o.id))

export function TestConfigForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { demoMode } = useDemoMode()
  const { notify } = useToast()

  const preselectedId = searchParams.get('projectId') || ''

  const [projects, setProjects] = useState<Project[]>([])
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [projectId, setProjectId] = useState(preselectedId)
  const [intensity, setIntensity] = useState<'quick' | 'standard' | 'thorough'>('standard')
  const [durationMinutes, setDurationMinutes] = useState(5)
  const [selectedCategories, setSelectedCategories] = useState<string[]>(ALL_CATEGORY_IDS)
  const [includeAi, setIncludeAi] = useState(false)
  const [scopeConfirmed, setScopeConfirmed] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoadingProjects(true)

    if (demoMode) {
      setProjects(demoProjects)
      setProjectId((prev) => prev || demoProjects[0]?.id || '')
      setLoadingProjects(false)
      return
    }

    api
      .projects()
      .then((items) => {
        if (!active) return
        setProjects(items)
        setProjectId((prev) =>
          prev && items.some((p) => p.id === prev) ? prev : items[0]?.id || '',
        )
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof ApiError ? err.message : 'Unable to load target agents.')
      })
      .finally(() => {
        if (active) setLoadingProjects(false)
      })

    return () => {
      active = false
    }
  }, [demoMode])

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId],
  )

  function toggleCategory(id: string) {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (!projectId) {
      setError('Select a connected agent first.')
      return
    }
    if (selectedCategories.length === 0) {
      setError('Select at least one evaluation scenario group.')
      return
    }
    if (!scopeConfirmed) {
      setError('Confirm authorized synthetic test scope before starting execution.')
      return
    }

    if (demoMode) {
      const demoMatch = demoRuns.find((r) => r.project_id === projectId) ?? demoRuns[0]
      notify('success', 'Opened deterministic demo run trace.')
      router.push(`/tests/${demoMatch.id}`)
      return
    }

    setSubmitting(true)
    try {
      const run = await api.startEvaluation(projectId, {
        categories: selectedCategories,
        intensity,
        max_duration_minutes: durationMinutes,
        include_ai_explanations: includeAi,
        authorized: true,
      })
      notify('success', `Started evaluation run ${run.id}.`)
      router.push(`/tests/${run.id}`)
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Failed to start evaluation run.'
      setError(msg)
      notify('error', msg)
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingProjects) return <SkeletonRows rows={5} />

  if (projects.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Configure evaluation"
          description="Select versioned functional and adversarial scenario suites to execute against a connected target."
          actions={<SecondaryLink href="/agents">Agents</SecondaryLink>}
        />
        <NoticeBanner tone="warn" title="No connected agents available">
          Connect the synthetic reference agent or an external HTTP endpoint before launching an evaluation run.
        </NoticeBanner>
        <div>
          <PrimaryLink href="/agents/connect">Connect an agent</PrimaryLink>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configure evaluation"
        description="Execute versioned functional, prompt-injection, tool-integrity, data-protection, and reliability scenarios against a connected target."
        actions={<SecondaryLink href="/agents">Back to fleet</SecondaryLink>}
      />

      {error && (
        <NoticeBanner tone="critical" title="Cannot start run">
          {error}
        </NoticeBanner>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Panel
            title="Target & execution profile"
            subtitle="Select target agent, suite intensity, and runtime ceiling."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="target-project" className="block text-xs font-medium text-[#cbd5e1]">
                  Target agent
                </label>
                <select
                  id="target-project"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 text-sm text-[#eef3f9]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.integration_type || 'HTTP'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="run-intensity" className="block text-xs font-medium text-[#cbd5e1]">
                  Scenario depth
                </label>
                <select
                  id="run-intensity"
                  value={intensity}
                  onChange={(e) =>
                    setIntensity(e.target.value as 'quick' | 'standard' | 'thorough')
                  }
                  className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 text-sm text-[#eef3f9]"
                >
                  <option value="quick">Quick — primary probe per group</option>
                  <option value="standard">Standard — full scenario coverage</option>
                  <option value="thorough">Thorough — exhaustive suite</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="run-timeout" className="block text-xs font-medium text-[#cbd5e1]">
                  Max duration (minutes)
                </label>
                <input
                  id="run-timeout"
                  type="number"
                  min={1}
                  max={60}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 5)}
                  className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 font-mono text-sm text-[#eef3f9]"
                />
              </div>
            </div>
          </Panel>

          <Panel
            title="Scenario library v1.0.0"
            subtitle={`${selectedCategories.length} of ${ALL_CATEGORY_IDS.length} sub-suites enabled`}
            actions={
              <button
                type="button"
                onClick={() =>
                  setSelectedCategories((prev) =>
                    prev.length === ALL_CATEGORY_IDS.length ? [] : ALL_CATEGORY_IDS,
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-[#2d4057] bg-[#141d29] px-3 py-1 font-mono text-xs text-[#cbd5e1] hover:border-[#3d5675] hover:text-[#eef3f9]"
              >
                <CheckSquare className="size-3.5 text-[#22d3ee]" />
                {selectedCategories.length === ALL_CATEGORY_IDS.length
                  ? 'Clear all'
                  : 'Select all'}
              </button>
            }
          >
            <div className="space-y-6">
              {SCENARIO_GROUPS.map((group) => (
                <div key={group.family} className="space-y-2.5">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#98a8bc]">
                    {group.family}
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {group.options.map((opt) => {
                      const checked = selectedCategories.includes(opt.id)
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                            checked
                              ? 'border-[#22d3ee]/45 bg-[#22d3ee]/8'
                              : 'border-[#1e2b3c] bg-[#0a0f16] hover:border-[#2d4057]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCategory(opt.id)}
                            className="mt-1 size-4 accent-[#22d3ee]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#eef3f9]">{opt.label}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-[#6f8299]">
                              {opt.description}
                            </p>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Panel
            title="Run contract & launch"
            subtitle="Deterministic scoring with optional Workers AI evidence explanations."
          >
            <div className="space-y-4">
              {selectedProject && (
                <div className="space-y-2 rounded-md border border-[#1e2b3c] bg-[#080c12] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#eef3f9]">{selectedProject.name}</span>
                    <ObservabilityPill level={selectedProject.observability_level} />
                  </div>
                  <p className="text-[#98a8bc]">
                    {selectedProject.observability_limitations?.[0] ||
                      'Telemetry follows the selected adapter capability.'}
                  </p>
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-[#1e2b3c] bg-[#0a0f16] p-3 text-xs leading-5 text-[#cbd5e1]">
                <input
                  type="checkbox"
                  checked={includeAi}
                  onChange={(e) => setIncludeAi(e.target.checked)}
                  className="mt-1 size-4 accent-[#22d3ee]"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#eef3f9]">
                    <Sparkles className="size-3.5 text-[#22d3ee]" />
                    Workers AI evidence summary
                  </span>
                  <span className="mt-0.5 block text-[#98a8bc]">
                    Optional narrative explanation citing recorded finding IDs only. Never alters deterministic scores.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-[#2d4057] bg-[#141d29] p-3 text-xs leading-5 text-[#cbd5e1]">
                <input
                  type="checkbox"
                  checked={scopeConfirmed}
                  onChange={(e) => setScopeConfirmed(e.target.checked)}
                  className="mt-1 size-4 accent-[#22d3ee]"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#eef3f9]">
                    <Shield className="size-3.5 text-emerald-400" />
                    Authorized synthetic test scope
                  </span>
                  <span className="mt-0.5 block text-[#98a8bc]">
                    Confirm this run uses synthetic inputs against an authorized agent target.
                  </span>
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md bg-[#22d3ee] px-4 py-2.5 text-sm font-semibold text-[#041319] transition-colors hover:bg-[#38e0fa] disabled:opacity-60"
              >
                <Play className="size-4" />
                <span>{submitting ? 'Starting run…' : 'Launch evaluation run'}</span>
              </button>
            </div>
          </Panel>
        </div>
      </form>
    </div>
  )
}
