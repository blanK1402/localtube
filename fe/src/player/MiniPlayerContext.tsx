import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'

import type { Video } from '../types/video'
import {
  MiniPlayerActionsContext,
  MiniPlayerStateContext,
  type MiniPlayerActions,
  type MiniState,
  type ReturningVideo,
} from './useMiniPlayer'
import { parkVideo, releaseVideo } from './videoHandoff'

/** Time the watch page has to take back a <video> from the mini player before it is let go. */
const RETURN_TIMEOUT_MS = 3000

/** Keeps the mini player across the pages: it is shown while the reader is away from the watch page, and it remembers where the video was so the watch page can start from there. */
export function MiniPlayerProvider({ children }: { children: ReactNode }) {
  const [mini, setMini] = useState<MiniState | null>(null)
  const resumeRef = useRef<{ videoId: string; time: number } | null>(null)
  const returningRef = useRef<(ReturningVideo & { videoId: string }) | null>(null)

  const minimize = useCallback((video: Video, time: number, element?: HTMLVideoElement) => {
    if (element) {
      parkVideo(element)
    }
    setMini({ video, startAt: time, element })
  }, [])

  const close = useCallback(() => {
    setMini(null)
  }, [])

  const expand = useCallback((videoId: string, time: number, element?: HTMLVideoElement) => {
    if (element) {
      returningRef.current = { videoId, element, from: parkVideo(element) }
      window.setTimeout(() => {
        if (returningRef.current?.element === element) {
          returningRef.current = null
          releaseVideo(element)
        }
      }, RETURN_TIMEOUT_MS)
    } else {
      resumeRef.current = { videoId, time }
    }
    setMini(null)
  }, [])

  const takeResume = useCallback((videoId: string): number | null => {
    const resume = resumeRef.current
    if (resume?.videoId !== videoId) {
      return null
    }
    resumeRef.current = null
    return resume.time
  }, [])

  const takeReturning = useCallback((videoId: string): ReturningVideo | null => {
    const returning = returningRef.current
    if (returning?.videoId !== videoId) {
      return null
    }
    returningRef.current = null
    return { element: returning.element, from: returning.from }
  }, [])

  const actions = useMemo<MiniPlayerActions>(
    () => ({ minimize, close, expand, takeResume, takeReturning }),
    [minimize, close, expand, takeResume, takeReturning],
  )

  return (
    <MiniPlayerActionsContext.Provider value={actions}>
      <MiniPlayerStateContext.Provider value={mini}>{children}</MiniPlayerStateContext.Provider>
    </MiniPlayerActionsContext.Provider>
  )
}
