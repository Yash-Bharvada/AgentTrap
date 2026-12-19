import type { Metadata } from 'next'
import { DashboardScreen } from '@/components/agenttrap/dashboard-screen'

export const metadata: Metadata = { title: 'Security overview' }

export default function DashboardPage() {
  return <DashboardScreen />
}
