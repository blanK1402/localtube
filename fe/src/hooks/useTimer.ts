import { useCallback, useEffect, useMemo, useRef } from 'react'

interface Timer {
  /** Calls `callback` after `ms`. A call that was waiting is dropped: there is only one at a time. */
  start: (callback: () => void, ms: number) => void
  /** Drops the call that is waiting, if any. */
  clear: () => void
  /** A call is waiting. */
  pending: () => boolean
}

/** One `setTimeout` at a time, dropped when the component goes away. */
export function useTimer(): Timer {
  const id = useRef<number | undefined>(undefined)

  const clear = useCallback(() => {
    window.clearTimeout(id.current)
    id.current = undefined
  }, [])

  const start = useCallback(
    (callback: () => void, ms: number) => {
      clear()
      id.current = window.setTimeout(() => {
        id.current = undefined
        callback()
      }, ms)
    },
    [clear],
  )

  const pending = useCallback(() => id.current !== undefined, [])

  useEffect(() => clear, [clear])

  return useMemo(() => ({ start, clear, pending }), [start, clear, pending])
}
