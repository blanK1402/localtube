import type { MessageKey } from '../i18n'
import type { SortDirection } from '../components/SortControl'
import type { Video } from '../types/video'

/** `recent` is the order the server sends: the latest activity first. */
export const ACTIVITY_SORT_KEYS = ['recent', 'published', 'title', 'duration'] as const
export type ActivitySortKey = (typeof ACTIVITY_SORT_KEYS)[number]

export const ACTIVITY_SORT_LABELS: Record<ActivitySortKey, MessageKey> = {
  recent: 'activity.sortRecent',
  published: 'sort.published',
  title: 'sort.title',
  duration: 'sort.duration',
}

/** Smallest first, for the keys that sort by a value (`recent` keeps the server's order). */
const ASCENDING: Partial<Record<ActivitySortKey, (a: Video, b: Video) => number>> = {
  published: (a, b) => Date.parse(a.published_at ?? '') - Date.parse(b.published_at ?? '') || 0,
  title: (a, b) => a.title.localeCompare(b.title),
  duration: (a, b) => (a.duration_seconds ?? -1) - (b.duration_seconds ?? -1),
}

/** The direction a field starts with when it is picked: titles A to Z, the rest newest or biggest first. */
export function defaultActivityDirection(key: ActivitySortKey): SortDirection {
  return key === 'title' ? 'asc' : 'desc'
}

/** A sorted copy. `recent` descending is the server's order; ascending is its reverse. */
export function sortActivityVideos(videos: Video[], key: ActivitySortKey, direction: SortDirection): Video[] {
  if (key === 'recent') return direction === 'desc' ? videos : [...videos].reverse()
  const compare = ASCENDING[key]
  const sign = direction === 'asc' ? 1 : -1
  return compare ? [...videos].sort((a, b) => sign * (compare(a, b) || 0)) : videos
}
