'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, ArrowUpRight, Bot, BookOpenCheck, FileText, LayoutDashboard, Menu, Radio, Settings2, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

const navigation = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard, group: 'Workspace' },
  { label: 'Agents', href: '/agents', icon: Bot, group: 'Workspace' },
  { label: 'Run evaluation', href: '/tests/new', icon: Activity, group: 'Workspace' },
  { label: 'Reports', href: '/reports', icon: FileText, group: 'Workspace' },
]

function isCurrentPath(pathname: string, href: string) {
  if (href === '/tests/new') return pathname.startsWith('/tests/')
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`))
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { demoMode, setDemoMode } = useDemoMode()
  const [mobileOpen, setMobileOpen] = useState(false)
  const pageTitle = pathname === '/agents/connect' ? 'Connect an agent' : pathname === '/reports' ? 'Reports' : pathname.startsWith('/tests/') && pathname !== '/tests/new' ? 'Live testing' : pathname.startsWith('/reports/') ? 'Security report' : pathname === '/tests/new' ? 'Run evaluation' : navigation.find((item) => isCurrentPath(pathname, item.href))?.label ?? 'API status'

  return (
    <div className="app-frame">
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`} aria-label="Primary navigation">
        <Link href="/dashboard" className="brand-lockup" onClick={() => setMobileOpen(false)}>
          <span className="brand-mark" aria-hidden="true"><ShieldCheck size={19} strokeWidth={2.2} /></span>
          <span className="brand-name">agenttrap<span className="brand-period">.</span><small>SECURITY EVALUATION</small></span>
        </Link>
        <div className="workspace-select"><span className="workspace-dot" /><span><strong>Controlled environment</strong><small>AgentTrap workspace</small></span></div>
        <div className="nav-section-label">WORKSPACE</div>
        <nav className="primary-nav">
          {navigation.map(({ label, href, icon: Icon }) => (
            <Link href={href} key={href} onClick={() => setMobileOpen(false)} aria-current={isCurrentPath(pathname, href) ? 'page' : undefined} className={`nav-link ${isCurrentPath(pathname, href) ? 'nav-link-active' : ''}`}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'Agents' && <span className="nav-count">{demoMode ? '03' : ''}</span>}
            </Link>
          ))}
        </nav>
        <div className="nav-section-label nav-section-spaced">MANAGE</div>
        <nav className="primary-nav">
          <Link href="/agents/connect" onClick={() => setMobileOpen(false)} className={`nav-link ${isCurrentPath(pathname, '/agents/connect') ? 'nav-link-active' : ''}`} aria-current={pathname === '/agents/connect' ? 'page' : undefined}><Radio size={17} strokeWidth={1.8} /><span>Connect an agent</span></Link>
          <Link href="/system-status" onClick={() => setMobileOpen(false)} className={`nav-link ${pathname === '/system-status' ? 'nav-link-active' : ''}`} aria-current={pathname === '/system-status' ? 'page' : undefined}><Settings2 size={17} strokeWidth={1.8} /><span>API status</span></Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="docs-card"><BookOpenCheck size={16} /><div><strong>Built for controlled tests</strong><span>Only evaluate systems you are authorized to assess.</span></div></div>
          <div className="profile-row"><span className="profile-avatar" aria-hidden="true">AT</span><span className="profile-meta"><strong>Workspace session</strong><small>Identity managed by API</small></span></div>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <main id="main-content" tabIndex={-1} className="main-area">
        <header className="topbar">
          <div className="topbar-leading"><button className="mobile-menu" onClick={() => setMobileOpen((value) => !value)} aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>{mobileOpen ? <X size={19} /> : <Menu size={19} />}</button><div className="breadcrumbs"><span>AgentTrap</span><span className="crumb-slash">/</span><strong>{pageTitle}</strong></div></div>
          <div className="topbar-actions"><Link className="icon-button" href="/system-status" aria-label="View API status"><Settings2 size={17} /></Link><button className={`mode-switch ${demoMode ? 'mode-switch-on' : ''}`} type="button" aria-pressed={demoMode} onClick={() => setDemoMode(!demoMode)}><span className="mode-switch-dot" />{demoMode ? 'Demo data' : 'Live API'}</button></div>
        </header>
        {demoMode && <div className="demo-banner"><Sparkles size={14} /><span><strong>DEMO DATA</strong><span>Deterministic sample data only. Nothing here is from your API.</span></span><button type="button" onClick={() => setDemoMode(false)}>Switch to live API <ArrowUpRight size={13} /></button></div>}
        <div className="page-content">{children}</div>
        <footer className="app-footer"><span>AgentTrap <span aria-hidden="true">·</span> security evaluation console</span><span><span className="footer-status-dot" />{demoMode ? 'Demo environment' : 'Live API mode'}</span></footer>
      </main>
    </div>
  )
}
