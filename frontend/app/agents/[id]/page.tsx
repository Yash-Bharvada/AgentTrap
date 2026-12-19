import type { Metadata } from 'next'
import { AgentDetailScreen } from '@/components/agenttrap/agent-detail-screen'

export const metadata: Metadata = { title: 'Agent details' }

export default function AgentDetailPage() {
  return <AgentDetailScreen />
}
