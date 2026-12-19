'use client'

import { createContext, useContext, useMemo, useState } from 'react'

const DemoModeContext = createContext<{ demoMode: boolean; setDemoMode: (value: boolean) => void } | null>(null)

export function DemoModeProvider({ children }: { children: React.ReactNode }) {
  const defaultDemo = !Boolean(process.env.NEXT_PUBLIC_API_URL?.trim())
  const [demoMode, setDemoMode] = useState(defaultDemo)
  const value = useMemo(() => ({ demoMode, setDemoMode }), [demoMode])
  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>
}

export function useDemoMode() {
  const value = useContext(DemoModeContext)
  if (!value) throw new Error('useDemoMode must be used inside DemoModeProvider')
  return value
}
