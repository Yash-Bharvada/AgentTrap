'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'

type ToastKind = 'success' | 'error'
type ToastMessage = { id: number; kind: ToastKind; message: string }
const ToastContext = createContext<{ notify: (kind: ToastKind, message: string) => void } | null>(null)
let nextToastId = 0

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notify = useCallback((kind: ToastKind, message: string) => {
    if (timer.current) clearTimeout(timer.current)
    setToast({ id: ++nextToastId, kind, message })
  }, [])
  useEffect(() => {
    if (!toast) return
    timer.current = setTimeout(() => setToast(null), 4500)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [toast])
  return <ToastContext.Provider value={{ notify }}>{children}{toast && <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} key={toast.id}><span>{toast.kind === 'success' ? <CircleCheck size={17} /> : <CircleAlert size={17} />}</span><p>{toast.message}</p><button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}</ToastContext.Provider>
}

export function useToast() {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside ToastProvider')
  return value
}
