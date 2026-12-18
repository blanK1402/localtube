import { useCallback, useState } from 'react'

interface ToggleSet<T> {
  set: Set<T>
  has: (item: T) => boolean
  /** Adds the item when it is missing, removes it when it is there. */
  toggle: (item: T) => void
  replace: (items: Iterable<T>) => void
  /** Adds all of the items (`on`), or removes them. */
  setMany: (items: Iterable<T>, on: boolean) => void
}

/** A set of items that the screen toggles one by one, such as the channels picked in a list. */
export function useToggleSet<T>(initial: Iterable<T> = []): ToggleSet<T> {
  const [set, setSet] = useState<Set<T>>(() => new Set(initial))

  const toggle = useCallback((item: T) => {
    setSet((previous) => {
      const next = new Set(previous)
      if (next.has(item)) {
        next.delete(item)
      } else {
        next.add(item)
      }
      return next
    })
  }, [])

  const replace = useCallback((items: Iterable<T>) => setSet(new Set(items)), [])
  const setMany = useCallback((items: Iterable<T>, on: boolean) => {
    setSet((previous) => {
      const next = new Set(previous)
      for (const item of items) {
        if (on) {
          next.add(item)
        } else {
          next.delete(item)
        }
      }
      return next
    })
  }, [])
  const has = useCallback((item: T) => set.has(item), [set])

  return { set, has, toggle, replace, setMany }
}
