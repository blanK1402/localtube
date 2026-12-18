import { useCallback, useEffect, useState } from 'react'

import { apiFetch, isNotFound } from '../services/api'

interface ResourceState<T> {
  /** Path the data belongs to, so the data of another path is never shown. */
  path: string | null
  data: T | null
  error: boolean
  notFound: boolean
}

interface ApiResource<T> {
  data: T | null
  /** The data of this path is still being requested. */
  loading: boolean
  /** A request is under way while data is already on screen: the data is being refreshed. */
  refreshing: boolean
  error: boolean
  /** The API answered 404: the item asked for does not exist. */
  notFound: boolean
  /** Replaces the data with one returned by a request that changed it. */
  setData: (data: T) => void
  /** Requests the data again, keeping the current data on screen meanwhile. */
  reload: () => void
}

/** Requests one resource of the API. A null path waits: nothing is requested yet. */
export function useApiResource<T>(path: string | null): ApiResource<T> {
  const [state, setState] = useState<ResourceState<T> | null>(null)
  const [version, setVersion] = useState(0)
  // Requests under way. Counted, so an older request finishing does not hide a newer one.
  const [inFlight, setInFlight] = useState(0)

  useEffect(() => {
    if (path === null) {
      return
    }
    let cancelled = false
    setInFlight((count) => count + 1)

    apiFetch<T>(path)
      .then((data) => {
        if (!cancelled) {
          setState({ path, data, error: false, notFound: false })
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ path, data: null, error: true, notFound: isNotFound(error) })
        }
      })
      .finally(() => {
        setInFlight((count) => count - 1)
      })

    return () => {
      cancelled = true
    }
  }, [path, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  const setData = useCallback((data: T) => setState({ path, data, error: false, notFound: false }), [path])
  const current = state !== null && state.path === path ? state : null

  return {
    data: current?.data ?? null,
    loading: current === null,
    refreshing: current !== null && inFlight > 0,
    error: current?.error ?? false,
    notFound: current?.notFound ?? false,
    setData,
    reload,
  }
}
