import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { useWheelScroll } from '../hooks/useWheelScroll'
import { usePreferences } from '../preferences/usePreferences'
import './Rail.css'

interface RailProps {
  children: ReactNode
  /** Accessible name of the row. */
  label?: string
  /** Width of each item, any CSS length. Without it the items take their own width. */
  itemWidth?: string
  className?: string
}

/**
 * A horizontal row (categories, Shorts): no scrollbar; on the PC two round arrows show at the ends,
 * over a fade to the background, while there is more to see on that side; on a phone it slides
 * with the finger.
 */
export function Rail({ children, label, itemWidth, className }: RailProps) {
  const { t } = usePreferences()
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const node = track.current
    if (!node) {
      return
    }
    const max = node.scrollWidth - node.clientWidth
    setEdges({ start: node.scrollLeft <= 2, end: node.scrollLeft >= max - 2 })
  }, [])

  useEffect(() => {
    const node = track.current
    if (!node) {
      return
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    node.addEventListener('scroll', measure, { passive: true })
    return () => {
      observer.disconnect()
      node.removeEventListener('scroll', measure)
    }
  }, [measure])

  useWheelScroll(track)

  // New items change how far the row scrolls.
  useEffect(measure, [children, measure])

  const move = (direction: 1 | -1) => {
    const node = track.current
    node?.scrollBy({ left: direction * node.clientWidth * 0.85, behavior: 'smooth' })
  }

  return (
    <div
      className={className ? `rail ${className}` : 'rail'}
      style={itemWidth ? ({ '--rail-item': itemWidth } as CSSProperties) : undefined}
    >
      <div ref={track} className="rail__track" role="list" aria-label={label}>
        {children}
      </div>
      {!edges.start && (
        <div className="rail__edge rail__edge--start">
          <button type="button" className="rail__arrow" aria-label={t('rail.previous')} onClick={() => move(-1)}>
            <ChevronLeft size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
      {!edges.end && (
        <div className="rail__edge rail__edge--end">
          <button type="button" className="rail__arrow" aria-label={t('rail.next')} onClick={() => move(1)}>
            <ChevronRight size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

/** One item of a Rail. */
export function RailItem({ children }: { children: ReactNode }) {
  return (
    <div className="rail__item" role="listitem">
      {children}
    </div>
  )
}
