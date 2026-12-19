import type { Metadata } from 'next'
import { ConnectForm } from '@/components/agenttrap/connect-form'

export const metadata: Metadata = { title: 'Connect an agent' }

export default function ConnectPage() {
  return <ConnectForm />
}
