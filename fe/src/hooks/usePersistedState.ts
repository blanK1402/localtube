import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

/** Like `useState`, but the value is kept in localStorage so it survives reloads. */
export function usePersistedState<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved === null) {
        return initial
      }
      const parsed: unknown = JSON.parse(saved)
      return isValid(parsed) ? parsed : initial
    } catch {
      return initial
    }
  })

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])

  return [value, setValue]
}
