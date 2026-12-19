import type { Metadata } from 'next'
import { ReportScreen } from '@/components/agenttrap/report-screen'

export const metadata: Metadata = { title: 'Evaluation report' }

export default function ReportPage() {
  return <ReportScreen />
}
