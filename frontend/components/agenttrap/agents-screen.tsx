'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { ArrowRight, Bot, CircleAlert, Plus, Radio, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/agenttrap/api'
import { demoProjects } from '@/lib/agenttrap/demo-data'
import type { Project } from '@/lib/agenttrap/types'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

function runDate(value?: string | null) {
  if (!value) return 'Not evaluated'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date)
}

export function AgentsScreen() {
  const { demoMode } = useDemoMode()
  const { data, error, isLoading, mutate } = useSWR<Project[]>(demoMode ? null : 'projects', api.projects, { revalidateOnFocus: false })
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const projects = demoMode ? demoProjects : data ?? []
  const visibleProjects = projects.filter((project) => {
    const searchable = `${project.name} ${project.description ?? ''} ${project.framework ?? ''} ${project.integration_type}`.toLowerCase()
    return searchable.includes(query.trim().toLowerCase()) && (status === 'all' || project.status === status)
  })
  const unavailable = !demoMode && Boolean(error && !data)

  return <div className="agents-screen">
    <section className="page-heading"><div><h1>Connected agents</h1><p>Manage endpoints you have authorization to evaluate.</p></div><Link href="/agents/connect" className="button button-primary"><Plus size={15} />Connect agent</Link></section>
    {!demoMode && error && <div className="notice notice-error" role="alert"><CircleAlert size={17} /><div><strong>Couldn&apos;t load agents</strong><span>{error.message}</span></div><button type="button" className="text-button" onClick={() => void mutate()}>Retry</button></div>}
    <div className="toolbar filter-toolbar"><label className="search-field"><Search size={15} /><span className="sr-only">Search agents</span><input maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search agents" /></label><label className="agent-status-filter"><SlidersHorizontal size={15} /><span className="sr-only">Filter agents by status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="paused">Paused</option><option value="error">Error</option></select></label><span className="toolbar-count">{!demoMode && isLoading ? 'Loading agents…' : `${visibleProjects.length} ${visibleProjects.length === 1 ? 'agent' : 'agents'}`}</span></div>
    {!demoMode && isLoading && !data && <div className="table-empty"><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" /></div>}
    {unavailable ? <div className="empty-state"><span className="empty-icon"><CircleAlert size={20} /></span><h3>Agents unavailable</h3><p>The API could not be read. No demo projects were substituted.</p><button className="button button-quiet" type="button" onClick={() => void mutate()}>Retry</button></div> : visibleProjects.length ? <div className="agent-list">{visibleProjects.map((project) => <article className="agent-list-row" key={project.id}><div className="agent-list-identity"><span className="agent-avatar"><Bot size={17} /></span><div><Link href={`/agents/${encodeURIComponent(project.id)}`} className="agent-list-name">{project.name}</Link><span className="agent-list-description">{project.description || project.endpoint_url}</span></div></div><div className="agent-list-meta"><span>{project.framework || 'Framework not reported'}</span><span>{project.integration_type}</span><span>Last run {runDate(project.last_run?.started_at)}</span></div><span className={`status-pill status-${project.status}`}><i />{project.status}</span><div className="agent-list-metrics"><span>{project.last_run?.score == null ? '—' : `${project.last_run.score}`}<small>{project.last_run?.score == null ? 'score not reported' : 'score / 100'}</small></span><span>{project.last_run?.finding_count == null ? '—' : project.last_run.finding_count}<small>findings</small></span></div><div className="agent-list-actions"><Link href={`/agents/${encodeURIComponent(project.id)}`} className="agent-view-link">View details</Link><Link href={`/tests/new?project=${encodeURIComponent(project.id)}`} className="button button-quiet">Start evaluation<ArrowRight size={14} /></Link></div></article>)}</div> : !isLoading && <div className="empty-state"><span className="empty-icon"><Radio size={20} /></span><h3>{query || status !== 'all' ? 'No matching agents' : 'No agents connected'}</h3><p>{query || status !== 'all' ? 'Adjust the search or status filter to see more agents.' : 'Register an authorized endpoint to begin collecting evaluation evidence.'}</p>{!query && status === 'all' && <Link href="/agents/connect" className="button button-primary"><Plus size={15} />Connect an agent</Link>}</div>}
    <div className="safety-note"><ShieldCheck size={15} /><span>AgentTrap sends evaluation requests only to endpoints configured in your workspace. Verify authorization and scope before connecting.</span><Link href="/tests/new">Evaluation scope<ArrowRight size={13} /></Link></div>
  </div>
}
