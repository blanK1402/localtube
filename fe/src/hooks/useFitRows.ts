import { useLayoutEffect, useState, type DependencyList, type RefObject } from 'react'

/** The room kept under the page, for the bottom margin of the app. */
export const WINDOW_BOTTOM_ROOM = 40

/**
 * How many rows of a list fit in the window, so the page does not scroll. The rows are measured
 * on the page itself (their real height, scaled with the window). The card that holds the list
 * (the nearest `.subtitles-card`) is checked by its content, not its box: a card that fills the
 * window has its box at the bottom whatever its content, so only the content says how much room
 * there is. The count goes up while there is room for another row and down while the content runs
 * past the window. Each change measures again, until it settles. The count stays within `min` and
 * `max`. `deps` say when the list rendered or moved.
 */
export function useFitRows(
  listRef: RefObject<HTMLElement | null>,
  min: number,
  max: number,
  deps: DependencyList,
): number {
  const [rows, setRows] = useState(max)

  useLayoutEffect(() => {
    const measure = () => {
      const list = listRef.current
      const card = list?.closest<HTMLElement>('.subtitles-card')
      // Not rendered (for example, no results yet) or empty: nothing to fit.
      if (!list || !card || list.children.length === 0) {
        return
      }
      const rowHeight = list.getBoundingClientRect().height / list.children.length
      // The bottom of the card's content: its last child (the pager, or the list when there is none)
      // and the card's own bottom padding.
      const last = card.lastElementChild
      const padding = parseFloat(getComputedStyle(card).paddingBottom) || 0
      const contentBottom = (last ?? list).getBoundingClientRect().bottom + padding
      const slack = window.innerHeight - WINDOW_BOTTOM_ROOM - contentBottom
      const change = slack >= 0 ? Math.floor(slack / rowHeight) : -Math.ceil(-slack / rowHeight)
      if (change !== 0) {
        setRows((current) => Math.min(max, Math.max(min, current + change)))
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
    // The count itself is a dependency: each change is measured again, until it settles.
    // The other deps are the caller's: they say when the list rendered or moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, ...deps])

  return rows
}
