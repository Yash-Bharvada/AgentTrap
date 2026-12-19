import type { Metadata } from 'next'
import { LiveRunScreen } from '@/components/agenttrap/live-run-screen'

export const metadata: Metadata = { title: 'Evaluation run' }

export default function RunPage() {
  return <LiveRunScreen />
}
