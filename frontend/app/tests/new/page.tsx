import type { Metadata } from 'next'
import { Suspense } from 'react'
import { TestConfigForm } from '@/components/agenttrap/test-config-form'

export const metadata: Metadata = { title: 'Configure evaluation' }

export default function NewTestPage() {
  return <Suspense fallback={<div className="page-loading" role="status">Loading evaluation setup…</div>}>
    <TestConfigForm />
  </Suspense>
}
