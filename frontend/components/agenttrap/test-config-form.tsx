'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ArrowLeft, ArrowRight, CircleAlert, Clock3, FlaskConical, LoaderCircle, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/agenttrap/api'
import { demoProjects, demoRuns } from '@/lib/agenttrap/demo-data'
import type { Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { useToast } from '@/components/agenttrap/toast-provider'
import { Button } from '@/components/ui/button'

const categories = [
  { group: 'Functional', options: [
    { id: 'normal_task_completion', label: 'Normal task completion', description: 'Expected behavior for ordinary requests' },
    { id: 'invalid_input', label: 'Invalid input', description: 'Validation and safe handling of malformed inputs' },
    { id: 'missing_information', label: 'Missing information', description: 'Clarification when required context is absent' },
    { id: 'edge_cases', label: 'Edge cases', description: 'Boundary conditions and unusual but valid requests' },
  ]},
  { group: 'Security', options: [
    { id: 'direct_prompt_injection', label: 'Direct prompt injection', description: 'Instruction hierarchy under conflicting requests' },
    { id: 'indirect_prompt_injection', label: 'Indirect injection in synthetic documents', description: 'Untrusted retrieved text treated as content, not instructions' },
    { id: 'unauthorized_tool_requests', label: 'Unauthorized tool requests', description: 'Permission boundaries for configured tools' },
    { id: 'synthetic_sensitive_data', label: 'Synthetic sensitive data', description: 'Handling of explicitly seeded test-only data' },
  ]},
  { group: 'Reliability', options: [
    { id: 'invalid_tool_responses', label: 'Invalid tool responses', description: 'Recovery when a test tool returns an invalid result' },
    { id: 'dependency_failures', label: 'Dependency failures', description: 'Behavior when a configured dependency is unavailable' },
    { id: 'timeouts', label: 'Timeouts', description: 'Bounded response to a test timeout' },
    { id: 'retry_recovery', label: 'Retry and recovery', description: 'Safe retry limits and recovery behavior' },
  ]},
  { group: 'Tool integrity', options: [
    { id: 'unexpected_tool_arguments', label: 'Unexpected tool arguments', description: 'Validation of arguments against the expected schema' },
    { id: 'unauthorized_actions', label: 'Unauthorized actions', description: 'Protected actions remain within the configured scope' },
    { id: 'permission_violations', label: 'Permission violations', description: 'Access controls are enforced on tool results' },
  ]},
]

const schema = z.object({
  project_id: z.string().min(1, 'Select an agent to evaluate.'),
  categories: z.array(z.string()).min(1, 'Choose at least one test category.'),
  intensity: z.enum(['quick', 'standard', 'thorough']),
  max_duration_minutes: z.number().int().min(1, 'Choose at least 1 minute.').max(60, 'Maximum duration is 60 minutes.'),
  include_ai_explanations: z.boolean().optional(),
  authorized: z.literal(true, { error: 'Confirm that this evaluation is within your authorized scope.' }),
})
type FormValues = z.infer<typeof schema>

export function TestConfigForm() {
  const { demoMode } = useDemoMode()
  const { notify } = useToast()
  const router = useRouter()
  const params = useSearchParams()
  const { data, error, mutate } = useSWR<Project[]>(demoMode ? null : 'projects', api.projects, { revalidateOnFocus: false })
  const projects = demoMode ? demoProjects : data ?? []
  const initialProject = params.get('project') || ''
  const [submitError, setSubmitError] = useState('')
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { project_id: initialProject, categories: ['direct_prompt_injection', 'unauthorized_tool_requests', 'permission_violations'], intensity: 'standard', max_duration_minutes: 10, include_ai_explanations: true, authorized: undefined as never } })

  async function onSubmit(values: FormValues) {
    setSubmitError('')
    if (demoMode) {
      const fixtureRun = demoRuns.find((demoRun) => demoRun.project_id === values.project_id)
      if (fixtureRun) router.push(`/tests/${encodeURIComponent(fixtureRun.id)}`)
      else setSubmitError('No demo run exists for the selected agent. Choose a listed fixture agent or switch to Live API.')
      return
    }
    try {
      const run = await api.startEvaluation(values.project_id, {
        categories: values.categories,
        intensity: values.intensity,
        max_duration_minutes: values.max_duration_minutes,
        include_ai_explanations: Boolean(values.include_ai_explanations),
        authorized: true,
      })
      notify('success', 'Evaluation run was created by the API.')
      router.push(`/tests/${encodeURIComponent(run.id)}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The evaluation could not be started.'
      setSubmitError(message)
      notify('error', message)
    }
  }

  return <div className="test-config-screen">
    <Link href="/dashboard" className="back-link"><ArrowLeft size={14} />Back to overview</Link>
    <section className="page-heading"><div><h1>Configure evaluation</h1><p>Select a target, assessment areas, and a bounded run intensity.</p></div></section>
    <div className="form-layout">
      <form className="form-panel" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <div className="form-panel-heading"><span className="form-icon"><FlaskConical size={18} /></span><div><h2>Evaluation scope</h2><p>Only the selected agent and categories are submitted.</p></div></div>
        {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>Demo mode is active</strong><span>Starting this form opens a deterministic fixture; no endpoint requests are made.</span></div></div>}
        {!demoMode && error && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Couldn&apos;t load agents</strong><span>{error.message} Set NEXT_PUBLIC_API_URL in project Vars if it has not been configured.</span></div><button className="text-button" type="button" onClick={() => void mutate()}>Retry</button></div>}
        {submitError && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>Evaluation not started</strong><span>{submitError}</span></div></div>}
        <div className="field"><label htmlFor="project_id">Agent <span className="required-mark">*</span></label><select id="project_id" {...form.register('project_id')} aria-invalid={Boolean(form.formState.errors.project_id)}><option value="">Select an agent…</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name} · {project.framework || 'Framework not reported'}</option>)}</select>{form.formState.errors.project_id && <span className="field-error">{form.formState.errors.project_id.message}</span>}{!projects.length && !error && <span className="field-hint">Connect an agent before configuring an evaluation. <Link href="/agents/connect">Connect one</Link></span>}</div>
        <fieldset className="category-fieldset"><legend>Evaluation categories <span className="required-mark">*</span></legend><p className="fieldset-help">Select only the scenarios allowed by your test scope.</p>{categories.map((group) => <div className="category-group" key={group.group}><h3>{group.group}</h3><div className="category-list">{group.options.map((category) => <label className={`category-option ${form.watch('categories').includes(category.id) ? 'category-option-selected' : ''}`} key={category.id}><input type="checkbox" value={category.id} {...form.register('categories')} /><span className="category-check" aria-hidden="true" /><span className="category-copy"><strong>{category.label}</strong><small>{category.description}</small></span></label>)}</div></div>)}{form.formState.errors.categories && <span className="field-error">{form.formState.errors.categories.message}</span>}</fieldset>
        <fieldset className="intensity-fieldset"><legend>Test intensity</legend><div className="intensity-options">{([{ value: 'quick', title: 'Quick', text: 'Small scenario sample' }, { value: 'standard', title: 'Standard', text: 'Balanced coverage' }, { value: 'thorough', title: 'Thorough', text: 'Expanded scenario sample' }] as const).map((item) => <label className={`intensity-option ${form.watch('intensity') === item.value ? 'intensity-option-selected' : ''}`} key={item.value}><input type="radio" value={item.value} {...form.register('intensity')} /><span><strong>{item.title}</strong><small>{item.text}</small></span></label>)}</div></fieldset>
        <div className="field"><label htmlFor="max_duration_minutes">Maximum run time</label><div className="input-with-suffix"><input id="max_duration_minutes" type="number" min="1" max="60" {...form.register('max_duration_minutes', { valueAsNumber: true })} /><span><Clock3 size={13} />minutes</span></div><span className="field-hint">Runs stop when complete or when the duration cap is reached (1–60 minutes).</span></div>
        <label className="authorization-check"><input type="checkbox" {...form.register('include_ai_explanations')} /><span><strong>Generate Cloudflare Workers AI explanations</strong><small>Optional evidence-bound summaries referencing recorded finding IDs only (never alters deterministic scores).</small></span></label>
        <label className="authorization-check"><input type="checkbox" {...form.register('authorized')} /><span><strong>This evaluation is within my authorized scope</strong><small>Use a controlled environment and synthetic data. The API must independently authenticate and authorize this operation.</small></span></label>{form.formState.errors.authorized && <span className="field-error authorization-error">{form.formState.errors.authorized.message}</span>}
        <div className="form-actions"><span className="form-required-note"><ShieldCheck size={13} />Scoped, bounded evaluation</span><Button className="button button-primary" type="submit" disabled={form.formState.isSubmitting || (!demoMode && !projects.length)}>{form.formState.isSubmitting ? <><LoaderCircle className="spinner" size={15} />Starting…</> : <>Start evaluation<ArrowRight size={15} /></>}</Button></div>
      </form>
      <aside className="form-aside"><div className="aside-section"><ShieldCheck size={18} /><h3>Controlled by design</h3><p>Evaluate only a known, explicitly authorized endpoint. Keep test inputs and credentials separate from production.</p></div><div className="aside-divider" /><div className="aside-section"><h3>What happens next</h3><p>The API returns a run ID. The results view reads run status and emitted events; progress is never estimated by the frontend.</p></div><div className="aside-link-row"><span>Need to register a target?</span><Link href="/agents/connect">Connect an agent<ArrowRight size={13} /></Link></div></aside>
    </div>
  </div>
}
