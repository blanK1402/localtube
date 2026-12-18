import { useEffect, type RefObject } from 'react'

import { useActiveUser } from '../context/useUser'
import { API_BASE, apiFetch, authHeaders } from '../services/api'
import { recordWatchPosition } from './useWatchPositions'

/** Seconds between two reports while the video plays. */
const REPORT_INTERVAL_MS = 15_000
/** A video within this many seconds of its saved position is not resumed: it is almost over. */
const RESUME_END_MARGIN = 5
/**
 * The player starts by itself (autoplay) while the saved position is still being asked for. If
 * the answer comes after the video has played a few seconds, it still jumps to the saved
 * position; beyond this many seconds the viewer is taken to have chosen where they are.
 */
const RESUME_GRACE_SECONDS = 5

interface WatchRecord {
  last_position: number
}

/** Where the progress of each kind of video is saved: YouTube videos, or videos of the local folders. */
export type WatchResource = 'watched-videos' | 'local-watched-videos'

/** Keeps the watch progress of a video played on this machine. */
export function useWatchProgress(
  videoRef: RefObject<HTMLVideoElement | null>,
  videoId: number,
  resource: WatchResource = 'watched-videos',
): void {
  const userId = useActiveUser().id

  useEffect(() => {
    const element = videoRef.current
    if (!element) {
      return
    }

    const url = `${API_BASE}/users/${userId}/${resource}`
    let started = false
    let ready = false
    let cancelled = false
    let stopResume: (() => void) | undefined

    const report = (keepalive = false, closed = false) => {
      // Before the metadata the position is not known: a file being switched starts at 0.
      if (element.readyState < HTMLMediaElement.HAVE_METADATA) {
        return
      }
      const position = Math.floor(element.currentTime)
      if (resource === 'watched-videos') {
        recordWatchPosition(userId, videoId, position)
      }
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ video_id: videoId, position, closed }),
        keepalive,
      }).catch(() => undefined)
    }

    const onPlay = () => {
      started = true
      if (ready) {
        report()
      }
    }
    const onStop = () => {
      if (ready) {
        report(false, true)
      }
    }
    const onPageHide = () => {
      if (started && ready) {
        report(true, true)
      }
    }
    const timer = window.setInterval(() => {
      if (ready && !element.paused) {
        report()
      }
    }, REPORT_INTERVAL_MS)

    const markReady = () => {
      ready = true
      if (started) {
        report()
      }
    }

    element.addEventListener('play', onPlay)
    element.addEventListener('pause', onStop)
    element.addEventListener('ended', onStop)
    window.addEventListener('pagehide', onPageHide)

    apiFetch<WatchRecord>(`/users/${userId}/${resource}/${videoId}`)
      .then((record) => {
        if (cancelled) {
          return
        }
        if (record.last_position > 0) {
          stopResume = resumeAt(element, record.last_position, markReady)
        } else {
          markReady()
        }
      })
      .catch(() => {
        if (!cancelled) {
          markReady()
        }
      })

    return () => {
      cancelled = true
      window.clearInterval(timer)
      element.removeEventListener('play', onPlay)
      element.removeEventListener('pause', onStop)
      element.removeEventListener('ended', onStop)
      window.removeEventListener('pagehide', onPageHide)
      stopResume?.()
      if (started && ready) {
        report(true, true)
      }
    }
  }, [userId, videoId, resource, videoRef])
}

/** Moves the video to `position` once its duration is known. */
function resumeAt(element: HTMLVideoElement, position: number, done: () => void): () => void {
  const apply = () => {
    const almostEnd = element.duration - position < RESUME_END_MARGIN
    // Not when another place already took it past the saved position (the mini player's, a changed audio track).
    const atStart = element.currentTime < Math.min(RESUME_GRACE_SECONDS, position)
    if (atStart && !almostEnd) {
      element.currentTime = position
    }
    done()
  }

  if (element.readyState >= HTMLMediaElement.HAVE_METADATA) {
    apply()
    return () => undefined
  }
  element.addEventListener('loadedmetadata', apply, { once: true })
  return () => element.removeEventListener('loadedmetadata', apply)
}
