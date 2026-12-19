import type { Metadata } from 'next'
import { AgentsScreen } from '@/components/agenttrap/agents-screen'

export const metadata: Metadata = { title: 'Connected agents' }

export default function AgentsPage() {
  return <AgentsScreen />
}
