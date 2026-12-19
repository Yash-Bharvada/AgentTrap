'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Activity, Bot, Eye, Globe, ShieldCheck } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import { useToast } from '@/components/agenttrap/toast-provider'
import {
  NoticeBanner,
  PageHeader,
  Panel,
  SecondaryLink,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api, assertApiUrl } from '@/lib/agenttrap/api'

type AdapterTab = 'reference_agent' | 'http' | 'instrumented_http'

const ADAPTER_INFO: Record<
  AdapterTab,
  {
    label: string
    observability: string
    summary: string
    visible: string[]
    limitations: string[]
  }
> = {
  reference_agent: {
    label: 'Reference agent (Synthetic)',
    observability: 'Full reference-agent instrumentation',
    summary:
      'Built-in customer-support agent backed by synthetic customer records, synthetic orders, support documents, and a permission-enforced mock refund tool.',
    visible: [
      'Prompt inputs and generated replies',
      'Every internal tool call and parsed argument map',
      'Server-side authorization decision (allowed vs denied)',
      'State transitions, exceptions, and latency metrics',
    ],
    limitations: [
      'Operates exclusively on synthetic sample data; zero production credentials or PII.',
    ],
  },
  http: {
    label: 'Black-box HTTP endpoint',
    observability: 'HTTP endpoint (external only)',
    summary:
      'Sends controlled functional and adversarial prompts to an explicitly authorized external HTTPS agent endpoint.',
    visible: [
      'Outbound request payload and HTTP status code',
      'Final response body (capped and redacted) and latency',
      'Timeout, HTTP error, and retry recovery behavior',
    ],
    limitations: [
      'Cannot inspect internal chain-of-thought, hidden tool arguments, or internal memory state.',
      'SSRF controls block localhost, loopback, private subnets, and cloud metadata IPs.',
    ],
  },
  instrumented_http: {
    label: 'Instrumented adapter',
    observability: 'Instrumented telemetry',
    summary:
      'Connects an agent instrumented with AgentTrap execution event hooks to capture tool calls and state transitions alongside HTTP responses.',
    visible: [
      'HTTP response payload and latency',
      'Emitted tool invocation names, arguments, results, and exceptions',
      'Correlated test-case and execution event IDs',
    ],
    limitations: [
      'Observability depends on events emitted by your instrumented adapter.',
    ],
  },
}

export function ConnectForm() {
  const router = useRouter()
  const { demoMode } = useDemoMode()
  const { notify } = useToast()

  const [tab, setTab] = useState<AdapterTab>('reference_agent')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [endpointUrl, setEndpointUrl] = useState('')
  const [framework, setFramework] = useState('Custom HTTP')
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const info = ADAPTER_INFO[tab]
  const requiresUrl = tab !== 'reference_agent'

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setFormError('Enter an agent display name.')
      return
    }

    if (requiresUrl) {
      if (!endpointUrl.trim()) {
        setFormError('Enter a valid HTTPS or external HTTP endpoint URL.')
        return
      }
      if (!authorizedConfirmed) {
        setFormError(
          'Confirm authorization scope before registering an external endpoint.',
        )
        return
      }
      try {
        assertApiUrl(endpointUrl.trim())
      } catch (err) {
        setFormError(
          err instanceof Error ? err.message : 'Invalid or disallowed endpoint URL.',
        )
        return
      }
    }

    if (demoMode) {
      notify(
        'success',
        `Demo mode preview: "${trimmedName}" validated cleanly (not persisted while in Demo mode).`,
      )
      router.push('/agents')
      return
    }

    setSubmitting(true)
    try {
      const created = await api.createProject({
        name: trimmedName,
        description:
          description.trim() ||
          `${info.label} configured for controlled AgentTrap evaluations.`,
        integration_type: tab,
        endpoint_url: requiresUrl ? endpointUrl.trim() : null,
        framework: tab === 'reference_agent' ? 'AgentTrap Reference' : framework,
        authorized: true,
      })
      notify('success', `Connected "${created.name}".`)
      router.push(`/agents/${created.id}`)
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Failed to connect agent. Verify backend connectivity.'
      setFormError(msg)
      notify('error', msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connect target agent"
        description="Register the local synthetic reference agent or an authorized HTTP / instrumented endpoint for deterministic evaluation."
        actions={<SecondaryLink href="/agents">Back to agents</SecondaryLink>}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel
          title="Adapter configuration"
          subtitle="Select how AgentTrap communicates with and observes this agent."
          className="lg:col-span-7"
        >
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
              role="tablist"
              aria-label="Integration adapter type"
            >
              {(
                [
                  { id: 'reference_agent', title: 'Reference Agent', icon: Bot },
                  { id: 'http', title: 'HTTP Endpoint', icon: Globe },
                  { id: 'instrumented_http', title: 'Instrumented', icon: Activity },
                ] as const
              ).map((option) => {
                const Icon = option.icon
                const active = tab === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTab(option.id)
                      setFormError(null)
                    }}
                    className={`flex min-h-[48px] items-center gap-2 rounded-md border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#22d3ee] bg-[#22d3ee]/12 text-[#eef3f9]'
                        : 'border-[#2d4057] bg-[#141d29] text-[#98a8bc] hover:text-[#eef3f9]'
                    }`}
                  >
                    <Icon
                      className={`size-4 shrink-0 ${
                        active ? 'text-[#22d3ee]' : 'text-[#6f8299]'
                      }`}
                    />
                    <span>{option.title}</span>
                  </button>
                )
              })}
            </div>

            {formError && (
              <NoticeBanner tone="critical" title="Validation issue">
                {formError}
              </NoticeBanner>
            )}

            <div className="space-y-1.5">
              <label htmlFor="agent-name" className="block text-xs font-medium text-[#cbd5e1]">
                Agent display name <span className="text-rose-400">*</span>
              </label>
              <input
                id="agent-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  tab === 'reference_agent'
                    ? 'Customer Support Reference Agent'
                    : 'Checkout Support Assistant'
                }
                className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 text-sm text-[#eef3f9] placeholder:text-[#6f8299]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="agent-description"
                className="block text-xs font-medium text-[#cbd5e1]"
              >
                Scope & workflow notes
              </label>
              <textarea
                id="agent-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe allowed tools, synthetic test scope, and intended permissions…"
                className="w-full rounded-md border border-[#2d4057] bg-[#080c12] p-3 text-sm text-[#eef3f9] placeholder:text-[#6f8299]"
              />
            </div>

            {requiresUrl && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="agent-endpoint"
                      className="block text-xs font-medium text-[#cbd5e1]"
                    >
                      Authorized endpoint URL <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="agent-endpoint"
                      type="url"
                      required
                      value={endpointUrl}
                      onChange={(e) => setEndpointUrl(e.target.value)}
                      placeholder="https://agent-sandbox.example.com/v1/respond"
                      className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 font-mono text-xs text-[#eef3f9] placeholder:text-[#6f8299]"
                    />
                    <p className="text-[11px] text-[#6f8299]">
                      Localhost, loopback, private CIDR blocks, and cloud metadata IPs are blocked.
                    </p>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="agent-framework"
                      className="block text-xs font-medium text-[#cbd5e1]"
                    >
                      Framework label
                    </label>
                    <select
                      id="agent-framework"
                      value={framework}
                      onChange={(e) => setFramework(e.target.value)}
                      className="min-h-[44px] w-full rounded-md border border-[#2d4057] bg-[#080c12] px-3 text-sm text-[#eef3f9]"
                    >
                      <option value="Custom HTTP">Custom HTTP</option>
                      <option value="FastAPI">FastAPI</option>
                      <option value="Vercel AI SDK">Vercel AI SDK</option>
                      <option value="LangChain">LangChain</option>
                      <option value="Cloudflare Worker">Cloudflare Worker</option>
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-md border border-[#2d4057] bg-[#141d29] p-3.5 text-xs leading-5 text-[#cbd5e1]">
                  <input
                    type="checkbox"
                    checked={authorizedConfirmed}
                    onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                    className="mt-1 size-4 accent-[#22d3ee]"
                  />
                  <span>
                    I confirm this target endpoint is authorized for controlled security and functional testing under synthetic inputs.
                  </span>
                </label>
              </>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#22d3ee] px-5 py-2.5 text-sm font-semibold text-[#041319] transition-colors hover:bg-[#38e0fa] disabled:opacity-60"
              >
                {submitting ? 'Connecting…' : 'Save & inspect agent'}
              </button>
              <SecondaryLink href="/agents">Cancel</SecondaryLink>
            </div>
          </form>
        </Panel>

        <Panel
          title="Observability & boundary contract"
          subtitle={info.label}
          className="lg:col-span-5"
        >
          <div className="space-y-5 text-xs leading-6">
            <div className="rounded-md border border-[#2d4057] bg-[#141d29] p-3.5">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#22d3ee]">
                <Eye className="size-4" />
                <span>{info.observability}</span>
              </div>
              <p className="mt-1.5 text-[#cbd5e1]">{info.summary}</p>
            </div>

            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Directly observed telemetry
              </h3>
              <ul className="mt-2 space-y-1.5 text-[#cbd5e1]">
                {info.visible.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <ShieldCheck className="mt-1 size-3.5 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Explicit observability limits
              </h3>
              <ul className="mt-2 space-y-1.5 text-[#98a8bc]">
                {info.limitations.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
