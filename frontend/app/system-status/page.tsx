import type { Metadata } from 'next'
import { SystemStatusScreen } from '@/components/agenttrap/system-status-screen'

export const metadata: Metadata = { title: 'API status' }

export default function SystemStatusPage() {
  return <SystemStatusScreen />
}
