import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches now, and follows it as the window changes. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/**
 * Columns of the grid of long videos: the same steps as `.video-section__grid--long` (VideoSection.css),
 * so the feed is cut into blocks of whole rows.
 *
 * The queries are the CSS ones, word for word (`max-width`), and the step above is what is left. The
 * complements written by hand (`min-width: 1401px`) leave a gap on a window that is not a whole number
 * of pixels wide, which zoom and display scaling give: there the CSS drew 4 columns and this counted 3,
 * and the last row of every block came out incomplete.
 */
export function useLongColumns(): number {
  const upTo1400 = useMediaQuery('(max-width: 1400px)')
  const upTo1000 = useMediaQuery('(max-width: 1000px)')
  const upTo600 = useMediaQuery('(max-width: 600px)')
  return upTo600 ? 1 : upTo1000 ? 2 : upTo1400 ? 3 : 4
}
