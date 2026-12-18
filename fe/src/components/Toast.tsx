import { Check, CircleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'

import './Toast.css'

export type ToastTone = 'success' | 'error'

interface ToastProps {
  /** Text to show, or null when nothing is shown. */
  message: string | null
  /** Called once the message has been shown for its duration: the owner clears the message. */
  onDone: () => void
  /** `success` confirms an action; `error` says it failed (stays longer and is announced at once). */
  tone?: ToastTone
  /** Milliseconds the message stays on screen. */
  duration?: number
  /** Changes for every new message, so the same text shown twice restarts its time and its entrance. */
  token?: number
}

/**
 * Short feedback at the bottom right of the screen, such as "Changes saved.", gone after a few seconds.
 * It is a popover, so it is drawn in the top layer: a message given while a dialog is open shows above it.
 */
function Toast({ message, onDone, tone = 'success', duration, token = 0 }: ToastProps) {
  const shownFor = duration ?? (tone === 'error' ? 6000 : 3000)
  const ref = useRef<HTMLDivElement>(null)
  // The timer restarts only when the message changes, not when the owner passes a new callback.
  const doneRef = useRef(onDone)

  useEffect(() => {
    doneRef.current = onDone
  })

  useEffect(() => {
    if (message === null) {
      return
    }
    const timer = window.setTimeout(() => doneRef.current(), shownFor)
    return () => window.clearTimeout(timer)
  }, [message, shownFor, token])

  // Shown again for each message: the newest top-layer element is drawn last, above an open dialog.
  useLayoutEffect(() => {
    const element = ref.current
    if (message === null || !element || typeof element.showPopover !== 'function') {
      return
    }
    if (element.matches(':popover-open')) {
      element.hidePopover()
    }
    element.showPopover()
  }, [message, token])

  if (message === null) {
    return null
  }

  return (
    <div
      key={token}
      ref={ref}
      popover="manual"
      className={`toast toast--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
    >
      {tone === 'error' ? (
        <CircleAlert size={18} strokeWidth={2.2} aria-hidden="true" className="toast__icon" />
      ) : (
        <Check size={18} strokeWidth={2.2} aria-hidden="true" className="toast__icon" />
      )}
      <span className="toast__text">{message}</span>
    </div>
  )
}

export default Toast
