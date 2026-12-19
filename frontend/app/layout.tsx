/**
 * AgentTrap Console — Fault-Boundary Telemetry Bench (Operate Mode)
 * Surface hierarchy: #080c12 canvas -> #0e141d rail/panel -> #141d29 elevated drawer/table
 * Structural elevation: 1px hairline rules (#1e2b3c / #2d4057), zero ghost-card shadows
 * Primary accent: #22d3ee cyan (#041319 ink) | Semantic interlocks: #22c55e pass, #f59e0b warn, #f43f5e fail
 * Typography: Geist Sans + Geist Mono with tabular-nums on all metrics, timings, and scenario IDs
 */
import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { AppShell } from '@/components/agenttrap/app-shell'
import { DemoModeProvider } from '@/components/agenttrap/demo-mode'
import { ToastProvider } from '@/components/agenttrap/toast-provider'
import './globals.css'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'AgentTrap — AI Agent Security & Evaluation Bench',
  description:
    'Deterministic functional and adversarial testing, tool-authorization tracing, and evidence-backed evaluation reports for AI agents.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} dark`}>
      <body className="min-h-screen bg-[#080c12] font-sans text-[#eef3f9] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#22d3ee] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#041319]"
        >
          Skip to main content
        </a>
        <DemoModeProvider>
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </DemoModeProvider>
      </body>
    </html>
  )
}
