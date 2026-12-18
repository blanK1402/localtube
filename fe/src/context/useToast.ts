import { createContext, useContext } from 'react'

export interface ToastApi {
  /** Confirms an action that finished, such as "3 channels deleted.". */
  success: (text: string) => void
  /** Says an action failed. Errors of a form that stays open go next to its fields instead. */
  error: (text: string) => void
}

export const ToastContext = createContext<ToastApi | null>(null)

/** The app's one toast: a newer message replaces the one on screen, and it outlives a change of page. */
export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider')
  }
  return context
}
