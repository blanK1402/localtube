import { useCallback, useState } from 'react'

import { useToggleSet } from './useToggleSet'

/**
 * The select mode of a list: a button turns it on, the items then toggle instead of opening, a bar
 * carries the actions, and leaving it drops the choice. The same flow in every list of the app.
 */
export function useSelectMode<T>() {
  const [active, setActive] = useState(false)
  const chosen = useToggleSet<T>()
  const { replace, setMany } = chosen

  const start = useCallback(() => setActive(true), [])
  const stop = useCallback(() => {
    setActive(false)
    replace([])
  }, [replace])

  const { set } = chosen
  /** Every one of `ids` is chosen (and there is at least one). */
  const allOf = useCallback((ids: T[]) => ids.length > 0 && ids.every((id) => set.has(id)), [set])
  /** Chooses all of `ids`, or drops them when they were all chosen already. */
  const toggleAll = useCallback(
    (ids: T[]) => {
      const all = ids.length > 0 && ids.every((id) => set.has(id))
      setMany(ids, !all)
    },
    [set, setMany],
  )

  return { active, start, stop, allOf, toggleAll, ...chosen }
}
