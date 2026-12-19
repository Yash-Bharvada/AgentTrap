'use client'

import useSWR from 'swr'
import { CircleAlert, Clock3, RefreshCw, Server, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/agenttrap/api'
import { demoHealth } from '@/lib/agenttrap/demo-data'
import type { ApiHealth } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

function formatCheckedAt(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(date)
}

export function SystemStatusScreen() {
  const { demoMode } = useDemoMode()
  const { data, error, isLoading, mutate } = useSWR<ApiHealth>(demoMode ? null : 'health', api.health, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
  })
  const health = demoMode ? demoHealth : data

  return (
    <div className="status-screen">
      <section className="page-heading">
        <div>
          <h1>API status</h1>
          <p>Connection health reported by the configured backend.</p>
        </div>
        <button className="button button-quiet" type="button" onClick={() => void mutate()} disabled={isLoading}>
          <RefreshCw size={14} className={isLoading ? 'spinner' : ''} />
          Refresh
        </button>
      </section>

      <section className="panel status-panel">
        <div className="status-panel-top">
          <span className="status-panel-icon">
            <Server size={20} />
          </span>
          <div>
            <h2>AgentTrap API</h2>
            <p>{demoMode ? 'Demo fixture · no network check performed' : process.env.NEXT_PUBLIC_API_URL || 'NEXT_PUBLIC_API_URL is not configured'}</p>
          </div>
        </div>

        <div className="status-result">
          {isLoading && !demoMode ? (
            <>
              <span className="health-indicator" />
              <strong>Checking connection…</strong>
            </>
          ) : health?.status === 'ok' ? (
            <>
              <span className="health-indicator health-up" />
              <strong>Operational</strong>
              <span>Health endpoint returned <code>ok</code>.</span>
            </>
          ) : health?.status === 'degraded' ? (
            <>
              <span className="health-indicator health-degraded" />
              <strong>Degraded</strong>
              <span>The API reports partial availability.</span>
            </>
          ) : error ? (
            <>
              <span className="health-indicator health-degraded" />
              <strong>Unavailable</strong>
              <span>{error.message}</span>
            </>
          ) : (
            <>
              <span className="health-indicator" />
              <strong>Not checked</strong>
              <span>Switch to live API mode to query the backend.</span>
            </>
          )}
        </div>

        <div className="status-meta">
          <div className="status-meta-item">
            <span>
              <Clock3 size={13} />
              Last checked
            </span>
            <strong>{demoMode ? 'Demo fixture' : formatCheckedAt(health?.checked_at)}</strong>
          </div>
          {health?.version && (
            <div className="status-meta-item">
              <span>Version</span>
              <strong>{health.version}</strong>
            </div>
          )}
          {health?.gateway && (
            <div className="status-meta-item">
              <span>Gateway</span>
              <strong>{health.gateway}</strong>
            </div>
          )}
          {health?.d1_status && (
            <div className="status-meta-item">
              <span>Cloudflare D1</span>
              <strong>{health.d1_status}</strong>
            </div>
          )}
          {health?.backend_status && (
            <div className="status-meta-item">
              <span>Python backend</span>
              <strong>{health.backend_status}</strong>
            </div>
          )}
        </div>
      </section>

      <section className="panel status-details">
        <div className="status-detail-heading">
          <ShieldCheck size={16} />
          <h2>Connection details</h2>
        </div>
        <div className="status-detail-row">
          <span>Health endpoint</span>
          <code>GET /api/v1/health</code>
        </div>
        <div className="status-detail-row">
          <span>Polling interval</span>
          <span>30 seconds</span>
        </div>
        <div className="status-detail-row">
          <span>Live evaluation events</span>
          <span>1.5 second polling while a run is active</span>
        </div>
      </section>

      {error && (
        <div className="notice notice-error status-error-notice" role="alert">
          <CircleAlert size={16} />
          <div>
            <strong>Backend not reachable</strong>
            <span>Check the API URL, CORS policy, network access, and the backend&apos;s health endpoint.</span>
          </div>
        </div>
      )}

      <div className="safety-note">
        <ShieldCheck size={15} />
        <span>Connection status reflects the backend response only; it does not verify user authorization or test scope.</span>
      </div>
    </div>
  )
}
