import type { SearchMode } from '../types/search'
import type { Video } from '../types/video'

/** Videos per page. */
export const PAGE_SIZE = 40

/** Seed of the random order for this session. */
const SESSION_SEED = Math.floor(Math.random() * 2 ** 31)

/** Kind of video a list shows: long videos, or Shorts. The API takes one of them per feed. */
export type FeedFormat = 'video' | 'short'

/** Path of a page of the home list, or of the watch page's list: one kind of video at a time. */
export function pagePath(
  query: string,
  category: string | null,
  page: number,
  mode: SearchMode,
  userId: number,
  format: FeedFormat,
  channelYoutubeId: string | null = null,
  searchAllFormats = false,
): string {
  // Built with set(), one name at a time: the values are kept as text.
  // constructor (Chrome 61). It turned the object into "[object Object]", so limit and skip
  // were never sent and every page was the first one.
  const params = new URLSearchParams()
  params.set('limit', String(PAGE_SIZE))
  params.set('skip', String(page * PAGE_SIZE))
  params.set('format', format)
  if (mode === 'downloaded') {
    params.set('status', 'ready')
  }
  if (category) {
    params.set('category', category)
  }
  if (channelYoutubeId !== null) {
    params.set('channel_youtube_id', channelYoutubeId)
    return `/videos?${params.toString()}`
  }
  if (query) {
    params.set('q', query)
    if (searchAllFormats) {
      // A text search lists videos and Shorts together; the feed (no text) needs one kind.
      params.delete('format')
    }
    params.set('sort', 'relevance')
    return `/videos?${params.toString()}`
  }
  params.set('user_id', String(userId))
  params.set('seed', String(SESSION_SEED))
  return `/videos/feed?${params.toString()}`
}

/** Appends the videos that are not already in the list, keeping the order they came in. */
export function addUnique(current: Video[], incoming: Video[]): Video[] {
  const seen = new Set(current.map((video) => video.video_id))
  return [...current, ...incoming.filter((video) => !seen.has(video.video_id))]
}
