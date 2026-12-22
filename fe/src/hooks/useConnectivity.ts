import { useEffect, useState } from 'react'

import { apiFetch } from '../services/api'

/** How often the page asks again. The API keeps its answer for a minute too. */
const POLL_MS = 60_000

interface Connectivity {
  internet: boolean
}

/**
 * Whether the server reaches YouTube: false means "sin internet", where what is downloaded still
 * plays and nothing new can be downloaded. True until the first answer, and while the API itself
 * cannot be reached (that is a different failure, shown by the pages).
 */
export function useConnectivity(): boolean {
  const [online, setOnline] = useState(true)

  useEffect(() => {
    let cancelled = false
    const check = () => {
      apiFetch<Connectivity>('/connectivity')
        .then((answer) => {
          if (!cancelled) setOnline(answer.internet)
        })
        .catch(() => {})
    }
    check()
    const timer = window.setInterval(check, POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return online
}
