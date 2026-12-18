import { useEffect, useState } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'

import { apiFetch, isNotFound } from '../services/api'
import type { SearchMode } from '../types/search'
import { VIDEO_FORMAT, type Video } from '../types/video'
import NotFoundPage from './NotFoundPage'
import WatchPage from './WatchPage'

/** Path of the watch route. */
export const WATCH_PATH = '/watch'

/** Path of the Shorts route: Shorts play here, never on the watch route. */
export const SHORTS_PATH = '/shorts'

/** Query parameter that holds the video id on the watch and Shorts routes. */
export const VIDEO_PARAM = 'v'

interface WatchRouteProps {
  onPlay: (video: Video) => void
  /** Where the side list looks for videos: the filter selected on the home page. */
  searchMode: SearchMode
}

function fetchVideo(videoId: string): Promise<Video> {
  return apiFetch<Video>(`/videos/by-video-id/${encodeURIComponent(videoId)}`)
}

/**
 * The video named by the `v` parameter of the current route. The video comes from the route state
 * when the page that opened it passed it, otherwise it is fetched by its id.
 */
export function useRouteVideo(): {
  videoId: string | null
  video: Video | null
  /** The request for the video failed. */
  failed: boolean
  /** The API answered 404: there is no video with this id. */
  notFound: boolean
} {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const videoId = searchParams.get(VIDEO_PARAM)

  const passed = (location.state as { video?: Video } | null)?.video
  const hasPassed = passed !== undefined && passed.video_id === videoId

  const [fetched, setFetched] = useState<{ id: string; video: Video } | null>(null)
  const [failure, setFailure] = useState<{ id: string; notFound: boolean } | null>(null)

  useEffect(() => {
    if (!videoId || hasPassed) {
      return
    }
    let cancelled = false
    fetchVideo(videoId)
      .then((video) => {
        if (!cancelled) {
          setFetched({ id: videoId, video })
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFailure({ id: videoId, notFound: isNotFound(error) })
        }
      })
    return () => {
      cancelled = true
    }
  }, [videoId, hasPassed])

  const video = hasPassed ? passed : fetched?.id === videoId ? fetched.video : null
  const failedHere = failure !== null && videoId !== null && failure.id === videoId
  return { videoId, video, failed: failedHere, notFound: failedHere && failure.notFound }
}

/** Watch route, `/watch?v=<id>`. A Short that lands here goes to the Shorts route. */
function WatchRoute({ onPlay, searchMode }: WatchRouteProps) {
  const { videoId, video, failed, notFound } = useRouteVideo()

  if (!videoId || notFound) {
    return <NotFoundPage />
  }
  if (failed) {
    return <Navigate to="/" replace />
  }
  if (!video) {
    return null
  }
  if (video.format === VIDEO_FORMAT.SHORT) {
    return <Navigate to={`${SHORTS_PATH}?${VIDEO_PARAM}=${encodeURIComponent(video.video_id)}`} replace state={{ video }} />
  }

  return <WatchPage key={video.video_id} video={video} onPlay={onPlay} searchMode={searchMode} />
}

export default WatchRoute
