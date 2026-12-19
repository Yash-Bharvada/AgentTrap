'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ArrowLeft, ArrowRight, Bot, CircleAlert, CircleCheck, Code2, LoaderCircle, Radio, ShieldCheck, Terminal } from 'lucide-react'
import { useState } from 'react'
import { api, assertApiUrl } from '@/lib/agenttrap/api'
import { safeJsonPreview } from '@/lib/agenttrap/safe-json'
import { useToast } from '@/components/agenttrap/toast-provider'
import type { Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { Button } from '@/components/ui/button'

type ConnectionMethod = 'reference_agent' | 'http' | 'instrumented_http'

const schema = z
  .object({
    method: z.enum(['reference_agent', 'http', 'instrumented_http']),
    name: z.string().trim().min(2, 'Use at least 2 characters.').max(80, 'Keep the name under 80 characters.'),
    description: z.string().trim().max(240, 'Keep the description under 240 characters.'),
    endpoint_url: z.string().trim(),
    protocol: z.string().min(1, 'Choose a protocol.'),
    framework: z.string(),
    authorized: z.literal(true, { error: 'Confirm that you are authorized to evaluate this endpoint.' }),
  })
  .superRefine((val, ctx) => {
    if (val.method !== 'reference_agent') {
      if (!val.endpoint_url) {
        ctx.addIssue({ code: 'custom', path: ['endpoint_url'], message: 'An endpoint URL is required for HTTP integrations.' })
        return
      }
      try {
        assertApiUrl(val.endpoint_url)
      } catch {
        ctx.addIssue({ code: 'custom', path: ['endpoint_url'], message: 'Enter a valid http or https URL without credentials.' })
      }
    }
  })

type FormValues = z.infer<typeof schema>

export function ConnectForm() {
  const router = useRouter()
  const { demoMode } = useDemoMode()
  const { notify } = useToast()
  const [submitError, setSubmitError] = useState('')
  const [createdProject, setCreatedProject] = useState<Project | null>(null)
  const [connectionResult, setConnectionResult] = useState<string | null>(null)
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      method: 'reference_agent',
      name: '',
      description: '',
      endpoint_url: '',
      protocol: 'OpenAI-compatible',
      framework: '',
      authorized: undefined as never,
    },
  })
  const method = form.watch('method')

  function selectMethod(next: ConnectionMethod) {
    form.setValue('method', next, { shouldValidate: true })
    setCreatedProject(null)
    setConnectionResult(null)
    setSubmitError('')
  }

  async function saveProject(values: FormValues) {
    if (createdProject) return createdProject
    const project = await api.createProject({
      name: values.name,
      description: values.description,
      endpoint_url: values.method === 'reference_agent' ? null : assertApiUrl(values.endpoint_url),
      integration_type: values.method,
      protocol: values.method === 'reference_agent' ? 'Built-in Reference Agent' : values.protocol,
      framework: values.method === 'reference_agent' ? 'AgentTrap Reference Agent' : values.framework,
      authorized: true,
    })
    setCreatedProject(project)
    return project
  }

  async function onSubmit(values: FormValues) {
    setSubmitError('')
    if (demoMode) {
      setSubmitError('Demo mode does not create or register agents. Switch to Live API to save this configuration.')
      return
    }
    try {
      const project = await saveProject(values)
      notify('success', `Agent “${project.name}” was registered by the API.`)
      router.push(`/agents/${encodeURIComponent(project.id)}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The agent could not be registered.'
      setSubmitError(message)
      notify('error', message)
    }
  }

  async function testConnection(values: FormValues) {
    setSubmitError('')
    setConnectionResult(null)
    if (demoMode) {
      setSubmitError('Demo mode never contacts an endpoint. Switch to Live API to run a real connection check.')
      return
    }
    try {
      const project = await saveProject(values)
      const result = await api.testConnection(project.id)
      setConnectionResult(result === undefined ? 'The API accepted the connection check and returned no response body.' : safeJsonPreview(result))
      notify('success', 'Connection-check response received from the API.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The connection check did not complete.'
      setSubmitError(message)
      notify('error', message)
    }
  }

  const endpointError = form.formState.errors.endpoint_url?.message

  return (
    <div className="connect-screen">
      <Link className="back-link" href="/agents"><ArrowLeft size={14} />Back to agents</Link>
      <section className="page-heading"><div><h1>Connect an agent</h1><p>Register the built-in reference agent or an authorized HTTP endpoint for evaluation.</p></div></section>
      <div className="form-layout">
        <form className="form-panel" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div className="form-panel-heading"><span className="form-icon"><Radio size={18} /></span><div><h2>Agent configuration</h2><p>Choose the visibility level that fits your integration.</p></div></div>
          {demoMode && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>Demo mode is active</strong><span>Configuration remains local to this form; no project or endpoint is created.</span></div></div>}
          {submitError && <div className="notice notice-error" role="alert"><CircleAlert size={16} /><div><strong>{createdProject ? 'Connection check failed' : 'Request not completed'}</strong><span>{submitError}</span></div></div>}
          {connectionResult && <div className="notice notice-success" role="status"><CircleCheck size={16} /><div><strong>Connection check response received</strong><span>Details below were returned directly by your API.</span><pre className="response-json">{connectionResult}</pre>{createdProject && <Link className="inline-link" href={`/agents/${encodeURIComponent(createdProject.id)}`}>Open registered agent<ArrowRight size={13} /></Link>}</div></div>}

          <fieldset className="method-fieldset">
            <legend>Integration method</legend>
            <div className="method-tabs" role="group" aria-label="Integration method">
              <button type="button" aria-pressed={method === 'reference_agent'} className={method === 'reference_agent' ? 'method-tab method-tab-active' : 'method-tab'} onClick={() => selectMethod('reference_agent')}><Bot size={15} />Reference agent</button>
              <button type="button" aria-pressed={method === 'http'} className={method === 'http' ? 'method-tab method-tab-active' : 'method-tab'} onClick={() => selectMethod('http')}><Radio size={15} />HTTP endpoint</button>
              <button type="button" aria-pressed={method === 'instrumented_http'} className={method === 'instrumented_http' ? 'method-tab method-tab-active' : 'method-tab'} onClick={() => selectMethod('instrumented_http')}><Code2 size={15} />Instrumented SDK</button>
            </div>
          </fieldset>

          {method === 'reference_agent' ? (
            <div className="method-note"><strong>Full reference-agent instrumentation</strong><p>Connects AgentTrap&apos;s runnable synthetic customer-support agent with full tool-call, permission, and event telemetry—no external API keys required.</p></div>
          ) : method === 'http' ? (
            <div className="method-note"><strong>Black-box HTTP visibility</strong><p>AgentTrap evaluates external HTTP responses and latency only. Internal tool calls are never inferred.</p></div>
          ) : (
            <div className="method-note sdk-note"><strong>Instrumented HTTP execution</strong><p>Ingests structured events and tool-call authorization records explicitly emitted by your endpoint&apos;s AgentTrap SDK telemetry payload.</p></div>
          )}

          <div className="field"><label htmlFor="name">Agent name <span className="required-mark">*</span></label><input id="name" placeholder={method === 'reference_agent' ? 'e.g. Customer support reference agent' : 'e.g. Customer support assistant'} autoComplete="off" {...form.register('name')} aria-invalid={Boolean(form.formState.errors.name)} aria-describedby={form.formState.errors.name ? 'name-error' : undefined} />{form.formState.errors.name && <span id="name-error" className="field-error">{form.formState.errors.name.message}</span>}</div>

          {method !== 'reference_agent' && (
            <div className="field"><label htmlFor="endpoint_url">Endpoint URL <span className="required-mark">*</span></label><input id="endpoint_url" type="url" inputMode="url" placeholder="https://staging.example.com/agent" autoComplete="url" {...form.register('endpoint_url')} aria-invalid={Boolean(endpointError)} aria-describedby={endpointError ? 'endpoint-help endpoint-error' : 'endpoint-help'} />{endpointError && <span id="endpoint-error" className="field-error">{endpointError}</span>}<span id="endpoint-help" className="field-hint">Use a controlled test endpoint. The backend validates DNS and blocks localhost, private, and cloud metadata IPs.</span></div>
          )}

          <div className="field"><label htmlFor="description">Description <span className="optional-mark">Optional</span></label><textarea id="description" rows={3} placeholder="What does this agent do?" {...form.register('description')} aria-invalid={Boolean(form.formState.errors.description)} />{form.formState.errors.description && <span className="field-error">{form.formState.errors.description.message}</span>}</div>

          {method !== 'reference_agent' && (
            <div className="form-row"><div className="field"><label htmlFor="protocol">Protocol</label><select id="protocol" {...form.register('protocol')}><option>OpenAI-compatible</option><option>Anthropic-compatible</option><option>Custom HTTP</option></select></div><div className="field"><label htmlFor="framework">Framework <span className="optional-mark">Optional</span></label><select id="framework" {...form.register('framework')}><option value="">Not specified</option><option>Custom</option><option>FastAPI</option><option>Vercel AI SDK</option><option>LangChain</option></select></div></div>
          )}

          {method === 'instrumented_http' && <section className="sdk-instructions" aria-labelledby="sdk-instructions-title"><div className="sdk-instructions-title"><Terminal size={15} /><h3 id="sdk-instructions-title">Instrumentation telemetry contract</h3></div><ol><li>Use <code>AgentTrapSDKRecorder</code> in your Python endpoint or emit a <code>telemetry</code> object in JSON responses.</li><li>Include <code>events</code> and <code>tool_calls</code> with <code>authorization_decision</code> (<code>allowed</code> / <code>denied</code>).</li><li>Never include raw credentials or production customer secrets.</li></ol></section>}

          <label className="authorization-check"><input type="checkbox" {...form.register('authorized')} /><span><strong>I confirm I&apos;m authorized to evaluate this agent</strong><small>Connect only systems you own or have explicit permission to test. Server-side SSRF and tool authorization checks still enforce policy independently.</small></span></label>
          {form.formState.errors.authorized && <span className="field-error authorization-error">{form.formState.errors.authorized.message}</span>}
          {createdProject && !connectionResult && <div className="notice notice-demo"><CircleAlert size={16} /><div><strong>Agent registered</strong><span>The API created this project. Run Test Connection or open the agent details page.</span></div></div>}
          <div className="form-actions"><span className="form-required-note"><span className="required-mark">*</span> Required field</span><div className="form-action-buttons"><button className="button button-quiet" type="button" disabled={form.formState.isSubmitting} onClick={() => void form.handleSubmit(testConnection)()}>{form.formState.isSubmitting ? <LoaderCircle className="spinner" size={15} /> : <Radio size={15} />}Test Connection</button><Button className="button button-primary" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? <><LoaderCircle className="spinner" size={15} />Saving…</> : <>Connect agent<ArrowRight size={15} /></>}</Button></div></div>
        </form>
        <aside className="form-aside"><div className="aside-section"><ShieldCheck size={18} /><h3>Before you connect</h3><p>Confirm this endpoint is within the scope you&apos;re permitted to evaluate, or use the built-in Reference Agent to test full instrumentation immediately.</p></div><div className="aside-divider" /><div className="aside-section"><h3>Outbound request safety</h3><p>The FastAPI service validates schemes, resolves DNS, blocks private and metadata IP ranges, and blocks redirects before contacting any external endpoint.</p></div><div className="aside-link-row"><span>Need to define test scope first?</span><Link href="/tests/new">Review evaluation setup<ArrowRight size={13} /></Link></div></aside>
      </div>
    </div>
  )
}
