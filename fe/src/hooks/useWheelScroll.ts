import { useEffect, type RefObject } from 'react'

/**
 * Makes the vertical mouse wheel move a row that scrolls sideways, while the pointer is over it: a
 * mouse has no other way to slide it. A sideways gesture (trackpad, Shift+wheel) already moves the
 * row by itself. At either end the wheel goes on to the page, so a row never traps it.
 */
export function useWheelScroll(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = ref.current
    if (!node) {
      return
    }
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
        return
      }
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      const max = node.scrollWidth - node.clientWidth
      const atEdge = delta < 0 ? node.scrollLeft <= 0 : node.scrollLeft >= max - 1
      if (max <= 0 || atEdge) {
        return
      }
      event.preventDefault()
      node.scrollLeft += delta
    }
    // Not passive: it has to cancel the page's own scroll.
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [ref])
}
