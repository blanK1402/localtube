import { useCallback, useMemo, useState, type ReactNode } from 'react'

import Toast, { type ToastTone } from '../components/Toast'
import { ToastContext, type ToastApi } from './useToast'

interface Shown {
  text: string
  tone: ToastTone
  token: number
}

/** Long texts stay longer: about 60 ms a character, between 3 s (6 s for errors) and 9 s. */
const durationOf = (text: string, tone: ToastTone) =>
  Math.min(9000, Math.max(tone === 'error' ? 6000 : 3000, text.length * 60))

/** Holds the toast on screen and gives `useToast` to the whole app. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null)

  const show = useCallback((text: string, tone: ToastTone) => {
    setShown((current) => ({ text, tone, token: (current?.token ?? 0) + 1 }))
  }, [])

  const api = useMemo<ToastApi>(
    () => ({ success: (text) => show(text, 'success'), error: (text) => show(text, 'error') }),
    [show],
  )

  const clear = useCallback(() => setShown(null), [])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toast
        message={shown?.text ?? null}
        tone={shown?.tone}
        token={shown?.token}
        duration={shown ? durationOf(shown.text, shown.tone) : undefined}
        onDone={clear}
      />
    </ToastContext.Provider>
  )
}
