import type { Metadata } from 'next'
import { ReportsScreen } from '@/components/agenttrap/reports-screen'

export const metadata: Metadata = { title: 'Reports' }

export default function ReportsPage() {
  return <ReportsScreen />
}
