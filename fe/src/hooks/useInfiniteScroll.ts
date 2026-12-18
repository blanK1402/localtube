import { useEffect, useRef } from 'react'

/** How far before the end, in pixels, the next page starts loading. */
const MARGIN_PX = 400

/**
 * Calls `onReachEnd` when the element returned by the hook comes into view, a little before the
 * reader gets there.
 */
export function useInfiniteScroll(onReachEnd: () => void, enabled: boolean) {
  const sentinel = useRef<HTMLDivElement>(null)
  const callback = useRef(onReachEnd)
  useEffect(() => {
    callback.current = onReachEnd
  }, [onReachEnd])

  useEffect(() => {
    const element = sentinel.current
    if (!enabled || !element) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          callback.current()
        }
      },
      { rootMargin: `${MARGIN_PX}px 0px` },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [enabled])

  return sentinel
}
