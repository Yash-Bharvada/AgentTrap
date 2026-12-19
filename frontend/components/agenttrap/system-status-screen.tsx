'use client'

import { useCallback, useEffect, useState } from 'react'
import { Activity, RefreshCw, Server, ShieldCheck } from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'
import {
  formatUtcDate,
  MetricStrip,
  NoticeBanner,
  PageHeader,
  Panel,
  SkeletonRows,
  StatusBadge,
} from '@/components/agenttrap/ui-primitives'
import { ApiError, api } from '@/lib/agenttrap/api'
import { demoHealth } from '@/lib/agenttrap/demo-data'
import type { ApiHealth } from '@/lib/agenttrap/types'

export function SystemStatusScreen() {
  const { demoMode } = useDemoMode()
  const [health, setHealth] = useState<ApiHealth | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const apiBase =
    process.env.NEXT_PUBLIC_API_URL?.trim() || 'Same-origin /api/v1'

  const load = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true)
      if (demoMode) {
        setHealth({ ...demoHealth, checked_at: new Date().toISOString() })
        setError(null)
        setLoading(false)
        setRefreshing(false)
        return
      }

      try {
        const result = await api.health()
        setHealth(result)
        setError(null)
      } catch (err) {
        setHealth(null)
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to reach the configured AgentTrap health endpoint.',
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [demoMode],
  )

  useEffect(() => {
    setLoading(true)
    void load(false)
    if (demoMode) return
    const timer = setInterval(() => void load(false), 30000)
    return () => clearInterval(timer)
  }, [demoMode, load])

  const statusNormalized = health?.status?.toLowerCase() ?? ''
  const isHealthy = ['ok', 'healthy', 'up', 'ready'].includes(statusNormalized)

  return (
    <div className="space-y-6">
      <PageHeader
        title="System status"
        description="Connection health, API gateway contract, and polling cadences reported by the configured AgentTrap backend."
        actions={
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#2d4057] bg-[#141d29] px-4 py-2 text-sm font-medium text-[#eef3f9] transition-colors hover:border-[#3d5675] hover:bg-[#1a2636] disabled:opacity-60"
          >
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Checking…' : 'Check health'}</span>
          </button>
        }
      />

      {loading ? (
        <SkeletonRows rows={4} />
      ) : (
        <>
          <MetricStrip
            items={[
              {
                label: 'Gateway State',
                value: error ? 'Unavailable' : isHealthy ? 'Operational' : health?.status || 'Unknown',
                tone: error ? 'critical' : isHealthy ? 'pass' : 'warn',
                hint: error ? 'Health endpoint failed to respond' : 'GET /api/v1/health responded',
              },
              {
                label: 'Reported Version',
                value: health?.version || '—',
                tone: 'cyan',
                hint: demoMode ? 'Deterministic demo fixture' : 'Backend release identifier',
              },
              {
                label: 'Last Verified',
                value: health?.checked_at ? formatUtcDate(health.checked_at) : '—',
                hint: 'UTC browser verification timestamp',
              },
              {
                label: 'Active Run Poll Rate',
                value: '1.5s',
                hint: 'Health refreshes every 30s',
              },
            ]}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Panel
              title="AgentTrap API endpoint"
              subtitle="Gateway routing and runtime health verification."
              actions={
                error ? (
                  <StatusBadge status="unavailable" label="Unavailable" />
                ) : isHealthy ? (
                  <StatusBadge status="ok" label="Operational" />
                ) : (
                  <StatusBadge status={health?.status || 'unknown'} />
                )
              }
              className="lg:col-span-7"
              noPadding
            >
              <div className="divide-y divide-[#1e2b3c]">
                <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#98a8bc]">
                    <Server className="size-4 text-[#22d3ee]" />
                    <span>Configured Base URL</span>
                  </div>
                  <code className="break-all font-mono text-xs text-[#eef3f9]">
                    {demoMode ? 'Demo fixture runtime (local)' : apiBase}
                  </code>
                </div>

                <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#98a8bc]">
                    <Activity className="size-4 text-[#22d3ee]" />
                    <span>Health Route</span>
                  </div>
                  <code className="font-mono text-xs text-[#cbd5e1]">
                    GET /api/v1/health
                  </code>
                </div>

                <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-medium text-[#98a8bc]">Health Message</span>
                  <span className="text-xs text-[#eef3f9]">
                    {error
                      ? error
                      : demoMode
                        ? 'Serving deterministic offline demonstration fixtures.'
                        : isHealthy
                          ? 'Gateway and backend health endpoint returned ok.'
                          : `Backend reported status "${health?.status}".`}
                  </span>
                </div>

                <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-medium text-[#98a8bc]">Storage & Telemetry Mode</span>
                  <span className="font-mono text-xs text-[#cbd5e1]">
                    {demoMode ? 'In-memory fixtures' : 'Cloudflare Worker + FastAPI + SQLite/D1'}
                  </span>
                </div>
              </div>
            </Panel>

            <Panel
              title="Telemetry & polling contracts"
              subtitle="Operational invariants enforced by this console."
              className="lg:col-span-5"
            >
              <div className="space-y-4 text-xs leading-6 text-[#98a8bc]">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-1 size-4 shrink-0 text-[#22d3ee]" />
                  <div>
                    <p className="font-medium text-[#eef3f9]">External URL safety controls</p>
                    <p>
                      Client and backend reject non-HTTP(S) schemes, localhost/loopback hosts, and private/metadata IP ranges prior to connection testing.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-1 size-4 shrink-0 text-[#22d3ee]" />
                  <div>
                    <p className="font-medium text-[#eef3f9]">Evidence preview redaction</p>
                    <p>
                      Sensitive headers, API keys, bearer tokens, emails, and phone numbers are masked in client evidence viewers.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-1 size-4 shrink-0 text-[#22d3ee]" />
                  <div>
                    <p className="font-medium text-[#eef3f9]">Non-fabricated scores</p>
                    <p>
                      Scores and findings come strictly from recorded execution evidence and deterministic formula v1.0.0.
                    </p>
                  </div>
                </div>
              </div>
            </Panel>
          </div>

          <NoticeBanner tone="info" title="Scope notice">
            Connection status verifies backend API availability only; it does not confirm third-party endpoint authorization or test permission scope.
          </NoticeBanner>
        </>
      )}
    </div>
  )
}
