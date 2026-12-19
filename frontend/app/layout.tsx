import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { AppShell } from '@/components/agenttrap/app-shell'
import { DemoModeProvider } from '@/components/agenttrap/demo-mode'
import { ToastProvider } from '@/components/agenttrap/toast-provider'
import './globals.css'

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata: Metadata = {
  title: { default: 'AgentTrap — Security evaluation console', template: '%s · AgentTrap' },
  description: 'Evaluate AI agents against authorized safety and security scenarios. Inspect runs, review findings, and track evidence in one controlled workspace.',
  applicationName: 'AgentTrap',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0a0f16',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <DemoModeProvider><ToastProvider><AppShell>{children}</AppShell></ToastProvider></DemoModeProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
