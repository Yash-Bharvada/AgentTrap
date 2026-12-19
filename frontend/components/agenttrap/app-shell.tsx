'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ComponentType } from 'react'
import {
  Activity,
  Bot,
  ChevronRight,
  Database,
  LayoutDashboard,
  Menu,
  Play,
  Plus,
  Radio,
  Shield,
  FileBarChart2,
  X,
} from 'lucide-react'
import { useDemoMode } from '@/components/agenttrap/demo-mode'

type NavItem = {
  href: string
  label: string
  icon: ComponentType<{ className?: string }>
  group: 'evaluate' | 'platform'
}

const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, group: 'evaluate' },
  { href: '/agents', label: 'Agents', icon: Bot, group: 'evaluate' },
  { href: '/tests/new', label: 'Run Evaluation', icon: Play, group: 'evaluate' },
  { href: '/reports', label: 'Reports', icon: FileBarChart2, group: 'evaluate' },
  { href: '/system-status', label: 'System Status', icon: Activity, group: 'platform' },
]

function resolveCrumb(pathname: string): string {
  if (pathname.startsWith('/agents/connect')) return 'Connect agent'
  if (pathname.startsWith('/agents/') && pathname !== '/agents') return 'Agent inspection'
  if (pathname.startsWith('/agents')) return 'Agents'
  if (pathname.startsWith('/tests/new')) return 'Run evaluation'
  if (pathname.startsWith('/tests/') && pathname.endsWith('/report')) return 'Evaluation report'
  if (pathname.startsWith('/tests/')) return 'Live test run'
  if (pathname.startsWith('/reports/')) return 'Report detail'
  if (pathname.startsWith('/reports')) return 'Reports'
  if (pathname.startsWith('/system-status')) return 'System status'
  return 'Overview'
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/dashboard'
  const { demoMode, setDemoMode } = useDemoMode()
  const [mobileOpen, setMobileOpen] = useState(false)
  const crumb = resolveCrumb(pathname)
  const apiUrlConfigured = Boolean(process.env.NEXT_PUBLIC_API_URL?.trim())

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const isNavActive = (href: string) =>
    href === '/dashboard'
      ? pathname === '/' || pathname === '/dashboard'
      : pathname === href ||
        pathname.startsWith(`${href}/`) ||
        (href === '/tests/new' && pathname.startsWith('/tests/'))

  const evaluateNav = navItems.filter((item) => item.group === 'evaluate')
  const platformNav = navItems.filter((item) => item.group === 'platform')

  const renderRailContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center gap-2.5 border-b border-[#1e2b3c] px-4">
          <div className="flex size-8 items-center justify-center rounded border border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#22d3ee]">
            <Shield className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-[#eef3f9]">
              AgentTrap
            </p>
            <p className="truncate font-mono text-[11px] text-[#6f8299]">
              Security Bench v0.1
            </p>
          </div>
        </div>

        <nav aria-label="Console sections" className="space-y-6 px-3 py-5">
          <div>
            <p className="px-2.5 pb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#6f8299]">
              Evaluation
            </p>
            <ul className="space-y-1">
              {evaluateNav.map((item) => {
                const Icon = item.icon
                const active = isNavActive(item.href)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[44px] items-center gap-3 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#eef3f9]'
                          : 'border-transparent text-[#98a8bc] hover:bg-[#141d29] hover:text-[#eef3f9]'
                      }`}
                    >
                      <Icon
                        className={`size-4 shrink-0 ${
                          active ? 'text-[#22d3ee]' : 'text-[#6f8299]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>

          <div>
            <p className="px-2.5 pb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-[#6f8299]">
              Platform
            </p>
            <ul className="space-y-1">
              {platformNav.map((item) => {
                const Icon = item.icon
                const active = isNavActive(item.href)
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[44px] items-center gap-3 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#eef3f9]'
                          : 'border-transparent text-[#98a8bc] hover:bg-[#141d29] hover:text-[#eef3f9]'
                      }`}
                    >
                      <Icon
                        className={`size-4 shrink-0 ${
                          active ? 'text-[#22d3ee]' : 'text-[#6f8299]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </nav>
      </div>

      <div className="border-t border-[#1e2b3c] p-3">
        <div className="rounded-md border border-[#1e2b3c] bg-[#0e141d] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#98a8bc]">
              Data Source
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium ${
                demoMode ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  demoMode ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              {demoMode ? 'Demo' : 'Live API'}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-5 text-[#6f8299]">
            {demoMode
              ? 'Deterministic local fixtures active. No live traffic sent.'
              : 'Connected to /api/v1 gateway for live evaluations.'}
          </p>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#080c12] text-[#eef3f9]">
      <aside
        aria-label="Primary sidebar"
        className="hidden w-60 shrink-0 border-r border-[#1e2b3c] bg-[#0a0f16] lg:block"
      >
        <div className="sticky top-0 h-screen overflow-y-auto">{renderRailContent()}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-[#2d4057] bg-[#0a0f16]">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="absolute top-2.5 right-2.5 inline-flex size-9 items-center justify-center rounded border border-[#2d4057] bg-[#141d29] text-[#eef3f9]"
            >
              <X className="size-4" />
            </button>
            {renderRailContent()}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#1e2b3c] bg-[#080c12]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="inline-flex size-10 items-center justify-center rounded-md border border-[#2d4057] bg-[#141d29] text-[#eef3f9] lg:hidden"
            >
              <Menu className="size-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <Link
                href="/dashboard"
                className="font-medium text-[#98a8bc] transition-colors hover:text-[#eef3f9]"
              >
                AgentTrap
              </Link>
              <ChevronRight className="size-3.5 shrink-0 text-[#6f8299]" />
              <span className="truncate font-semibold text-[#eef3f9]">{crumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDemoMode(!demoMode)}
              aria-pressed={demoMode}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                demoMode
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                  : 'border-[#2d4057] bg-[#141d29] text-[#cbd5e1] hover:border-[#3d5675] hover:text-[#eef3f9]'
              }`}
              title={
                demoMode
                  ? 'Demo fixture data is enabled. Click to switch to Live API.'
                  : 'Live API mode active. Click to inspect Demo fixture data.'
              }
            >
              {demoMode ? (
                <Database className="size-3.5 text-amber-400" />
              ) : (
                <Radio className="size-3.5 text-emerald-400" />
              )}
              <span className="hidden sm:inline">{demoMode ? 'Demo Data' : 'Live API'}</span>
            </button>

            {pathname !== '/agents/connect' && (
              <Link
                href="/agents/connect"
                className="hidden min-h-[40px] items-center gap-1.5 rounded-md border border-[#2d4057] bg-[#141d29] px-3 py-1.5 text-xs font-medium text-[#eef3f9] transition-colors hover:border-[#3d5675] hover:bg-[#1a2636] sm:inline-flex"
              >
                <Plus className="size-3.5" />
                Connect agent
              </Link>
            )}

            {pathname !== '/tests/new' && (
              <Link
                href="/tests/new"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-[#22d3ee] px-3.5 py-1.5 text-xs font-semibold text-[#041319] transition-colors hover:bg-[#38e0fa]"
              >
                <Play className="size-3.5" />
                <span>Run evaluation</span>
              </Link>
            )}
          </div>
        </header>

        {demoMode && (
          <div className="border-b border-amber-500/25 bg-amber-500/8 px-4 py-2.5 text-xs text-amber-100 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
              <p className="leading-5">
                <strong className="font-semibold text-amber-200">Demo mode enabled:</strong>{' '}
                Showing illustrative deterministic fixtures. No live requests are sent to agents or Cloudflare.
              </p>
              {apiUrlConfigured && (
                <button
                  type="button"
                  onClick={() => setDemoMode(false)}
                  className="font-mono text-xs font-semibold text-amber-200 underline underline-offset-4 hover:text-amber-100"
                >
                  Switch to Live API
                </button>
              )}
            </div>
          </div>
        )}

        <main
          id="main-content"
          className="flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          <div className="mx-auto w-full max-w-[1280px] space-y-6">{children}</div>
        </main>

        <footer className="border-t border-[#1e2b3c] bg-[#0a0f16] px-4 py-4 text-xs text-[#6f8299] sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              AgentTrap Evaluation Console — deterministic scenario verification and bounded observability.
            </span>
            <span className="font-mono text-[11px] text-[#6f8299]">
              Synthetic test scope only · Formula v1.0.0
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
