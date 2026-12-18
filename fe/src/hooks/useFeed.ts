import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { apiFetch } from '../services/api'
import type { SearchMode } from '../types/search'
import type { Video } from '../types/video'
import { addUnique, PAGE_SIZE, pagePath, type FeedFormat } from '../utils/feedPages'

interface FeedFilters {
  /** The kind of video the list shows: the API needs exactly one per feed. */
  format: FeedFormat
  /** Text typed in the search bar. */
  query: string
  /** Category chosen in the chips. */
  category: string | null
  /** Where the text search is answered from. */
  mode: SearchMode
  /** User whose feed is shown when there is no text search. */
  userId: number
  /** Only the stored videos of this channel (its YouTube id): the channel page. */
  channelYoutubeId?: string | null
  /** A text search lists every kind of video (the format is not sent); the feed still uses `format`. */
  searchAllFormats?: boolean
}

interface FeedState {
  /** Filters the videos belong to, so the videos of older filters are never shown. */
  key: string
  videos: Video[]
  /** Page to request next. */
  nextPage: number
  hasMore: boolean
  loading: boolean
  loadingMore: boolean
  error: boolean
}

interface UseFeedResult {
  /** Every video loaded so far, in the order of the feed. */
  videos: Video[]
  /** The first page is loading. */
  loading: boolean
  /** A further page is loading. */
  loadingMore: boolean
  /** More pages can be requested. */
  hasMore: boolean
  error: boolean
  /** Requests the next page and adds it to the videos. */
  loadMore: () => void
  /** Takes a video out of the list, after it was deleted. */
  removeVideo: (id: number) => void
}

const EMPTY_STATE: FeedState = {
  key: '',
  videos: [],
  nextPage: 0,
  hasMore: false,
  loading: true,
  loadingMore: false,
  error: false,
}

/** Loads a list of videos, one page at a time: the feed, or the matches of a text search. */
export function useFeed(filters: FeedFilters): UseFeedResult {
  const query = filters.query.trim()
  const category = filters.category
  const mode = filters.mode
  const userId = filters.userId
  const format = filters.format
  const channelYoutubeId = filters.channelYoutubeId ?? null
  const searchAllFormats = filters.searchAllFormats ?? false
  const key = `${userId}\u0000${query}\u0000${category ?? ''}\u0000${mode}\u0000${format}\u0000${channelYoutubeId ?? ''}\u0000${searchAllFormats}`
  const [state, setState] = useState<FeedState>(EMPTY_STATE)

  const latest = useRef(state)
  const busy = useRef(false)
  useEffect(() => {
    latest.current = state
  }, [state])

  useEffect(() => {
    let cancelled = false
    busy.current = true

    apiFetch<Video[]>(pagePath(query, category, 0, mode, userId, format, channelYoutubeId, searchAllFormats))
      .then((videos) => {
        if (!cancelled) {
          setState({
            key,
            videos: addUnique([], videos),
            nextPage: 1,
            hasMore: videos.length >= PAGE_SIZE,
            loading: false,
            loadingMore: false,
            error: false,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ ...EMPTY_STATE, key, loading: false, error: true })
        }
      })
      .finally(() => {
        if (!cancelled) {
          busy.current = false
        }
      })

    return () => {
      cancelled = true
      busy.current = false
    }
  }, [key, query, category, mode, userId, format, channelYoutubeId, searchAllFormats])

  const loadMore = useCallback(() => {
    const snapshot = latest.current
    if (busy.current || snapshot.key !== key || snapshot.loading || !snapshot.hasMore) {
      return
    }

    busy.current = true
    const page = snapshot.nextPage
    setState((prev) => (prev.key === key ? { ...prev, loadingMore: true } : prev))

    apiFetch<Video[]>(pagePath(query, category, page, mode, userId, format, channelYoutubeId, searchAllFormats))
      .then((videos) => {
        setState((prev) => {
          if (prev.key !== key) {
            return prev
          }
          const merged = addUnique(prev.videos, videos)
          return {
            ...prev,
            videos: merged,
            nextPage: page + 1,
            // A page with nothing new also ends the list: asking again would only repeat it,
            // in a loop while the end of the list stays on screen.
            hasMore: videos.length >= PAGE_SIZE && merged.length > prev.videos.length,
            loadingMore: false,
          }
        })
      })
      .catch(() => {
        setState((prev) =>
          prev.key !== key ? prev : { ...prev, hasMore: false, loadingMore: false },
        )
      })
      .finally(() => {
        busy.current = false
      })
  }, [key, query, category, mode, userId, format, channelYoutubeId, searchAllFormats])

  const removeVideo = useCallback(
    (id: number) => {
      setState((prev) => (prev.key === key ? { ...prev, videos: prev.videos.filter((video) => video.id !== id) } : prev))
    },
    [key],
  )

  const isCurrent = state.key === key
  const videos = useMemo(() => (isCurrent ? state.videos : []), [isCurrent, state.videos])

  return {
    videos,
    loading: !isCurrent || state.loading,
    loadingMore: isCurrent && state.loadingMore,
    hasMore: isCurrent && state.hasMore,
    error: isCurrent && state.error,
    loadMore,
    removeVideo,
  }
}
