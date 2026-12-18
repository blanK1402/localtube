import { useEffect, useRef } from 'react'

/**
 * Calls `tick` every `ms` while `active` is true. It does not call it at once: the caller asks
 * for the first answer itself. The latest `tick` is always the one called.
 */
export function usePolling(tick: () => unknown, ms: number, active = true): void {
  const latest = useRef(tick)
  useEffect(() => {
    latest.current = tick
  })

  useEffect(() => {
    if (!active) {
      return
    }
    const id = window.setInterval(() => void latest.current(), ms)
    return () => window.clearInterval(id)
  }, [ms, active])
}
