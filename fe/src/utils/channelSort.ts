import type { MessageKey } from '../i18n'
import type { ChannelListItem } from '../types/channel'
import type { SortDirection } from '../components/SortControl'

export const CHANNEL_SORT_KEYS = ['name', 'rate', 'videos', 'likes'] as const
export type ChannelSortKey = (typeof CHANNEL_SORT_KEYS)[number]

/** The translation of each channel order, shared by every list of channels. */
export const CHANNEL_SORT_LABELS: Record<ChannelSortKey, MessageKey> = {
  name: 'channels.sortName',
  rate: 'channels.sortRate',
  videos: 'channels.sortVideos',
  likes: 'channels.sortLikes',
}

const byName = (a: ChannelListItem, b: ChannelListItem) => a.name.localeCompare(b.name)

/** Smallest first. Each key's order, before the direction is applied. */
const ASCENDING: Record<ChannelSortKey, (a: ChannelListItem, b: ChannelListItem) => number> = {
  name: byName,
  rate: (a, b) => (a.rate ?? -1) - (b.rate ?? -1),
  videos: (a, b) => a.video_count - b.video_count,
  likes: (a, b) => a.like_count - b.like_count,
}

/** The direction a field starts with when it is picked: names A to Z, numbers biggest first. */
export function defaultChannelDirection(key: ChannelSortKey): SortDirection {
  return key === 'name' ? 'asc' : 'desc'
}

/**
 * A sorted copy of the channels. Without a direction, names go A to Z and the numbers biggest first
 * (the order of the channels page). With one, `asc` is smallest or A first and `desc` the reverse.
 */
export function sortChannels(channels: ChannelListItem[], key: ChannelSortKey, direction?: SortDirection): ChannelListItem[] {
  const compare = ASCENDING[key]
  const dir = direction ?? (key === 'name' ? 'asc' : 'desc')
  const sign = dir === 'asc' ? 1 : -1
  return [...channels].sort((a, b) => sign * compare(a, b) || byName(a, b))
}
