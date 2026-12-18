import { useEffect, useState } from 'react'

import { percentOf } from '../utils/percentOf'
import { fetchProgress, type DownloadProgress } from '../services/downloads'

/** How often the downloads that are running are asked for. */
const POLL_MS = 2500

type Listener = (progress: Map<number, DownloadProgress>) => void

// One request serves every card on the page: it runs while at least one card listens.
const listeners = new Set<Listener>()
let timer: number | undefined

async function poll() {
  try {
    const running = await fetchProgress()
    const byId = new Map(running.map((item) => [item.id, item] as const))
    listeners.forEach((listener) => listener(byId))
  } catch {
    // A user cannot ask for it, or the API is away: the cards stay without a number.
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    void poll()
    timer = window.setInterval(poll, POLL_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.clearInterval(timer)
    }
  }
}

export interface LiveDownload {
  /** How far it has got, 0 to 100; `null` while unknown. */
  percent: number | null
  /** It is running now. */
  running: boolean
  /** It was running and has left the running ones: it is finished (or failed; the card does not say which). */
  finished: boolean
}

const IDLE: LiveDownload = { percent: null, running: false, finished: false }

/** How far a download of the video `id` has got. Only asks while `enabled`. */
export function useDownloadProgress(id: number, enabled: boolean): LiveDownload {
  const [live, setLive] = useState<LiveDownload>(IDLE)

  useEffect(() => {
    if (!enabled) {
      return
    }
    let seen = false
    return subscribe((byId) => {
      const item = byId.get(id)
      if (!item) {
        setLive((current) => (seen ? { percent: null, running: false, finished: true } : current))
        return
      }
      seen = true
      setLive({
        percent: percentOf(item.downloaded_bytes, item.total_bytes),
        running: true,
        finished: false,
      })
    })
  }, [id, enabled])

  return enabled ? live : IDLE
}
