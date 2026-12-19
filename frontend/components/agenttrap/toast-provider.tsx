'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'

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
    timer.current = setTimeout(() => setToast(null), 5000)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [toast])

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      {toast && (
        <div
          key={toast.id}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
          className={`fixed right-4 bottom-4 z-50 flex max-w-md items-start gap-3 rounded-md border px-4 py-3 text-sm ${
            toast.kind === 'success'
              ? 'border-emerald-500/40 bg-[#0b1b15] text-emerald-100'
              : 'border-rose-500/45 bg-[#200c12] text-rose-100'
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {toast.kind === 'success' ? (
              <CheckCircle2 className="size-4 text-emerald-400" />
            ) : (
              <AlertCircle className="size-4 text-rose-400" />
            )}
          </span>
          <p className="min-w-0 flex-1 leading-5">{toast.message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded border border-transparent text-[#98a8bc] transition-colors hover:border-[#2d4057] hover:text-[#eef3f9]"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside ToastProvider')
  return value
}
