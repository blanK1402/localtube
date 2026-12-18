import { History, ThumbsDown, ThumbsUp, Users, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { useActivityVideos, type ActivityVideoList } from '../hooks/useActivityVideos'
import { useFollowedChannels } from '../hooks/useFollowedChannels'
import type { MessageKey } from '../i18n'
import type { Video } from '../types/video'
import ActivityChannelsPage from './ActivityChannelsPage'
import ActivityVideosPage from './ActivityVideosPage'

/** One list of the activity: its card in the overview and its page under `/activity/<path>`. */
export interface ActivityList {
  path: string
  title: MessageKey
  icon: LucideIcon
  /** How many items the list has for the active account. */
  useCount: () => number
  /** The page of the list. */
  page: (onPlay: (video: Video) => void) => ReactNode
}

interface VideoListOptions {
  path: string
  endpoint: ActivityVideoList
  icon: LucideIcon
  title: MessageKey
  emptyMessage: MessageKey
  errorMessage: MessageKey
}

function videoList({ path, endpoint, icon, title, emptyMessage, errorMessage }: VideoListOptions): ActivityList {
  return {
    path,
    title,
    icon,
    useCount: () => useActivityVideos(endpoint).videos.length,
    page: (onPlay) => (
      <ActivityVideosPage
        icon={icon}
        endpoint={endpoint}
        emptyMessage={emptyMessage}
        errorMessage={errorMessage}
        onPlay={onPlay}
      />
    ),
  }
}

interface ChannelListOptions {
  path: string
  icon: LucideIcon
  title: MessageKey
  emptyMessage: MessageKey
  errorMessage: MessageKey
}

function channelList({ path, icon, title, emptyMessage, errorMessage }: ChannelListOptions): ActivityList {
  return {
    path,
    title,
    icon,
    useCount: () => useFollowedChannels().channels.length,
    page: () => (
      <ActivityChannelsPage
        icon={icon}
        emptyMessage={emptyMessage}
        errorMessage={errorMessage}
      />
    ),
  }
}

export const ACTIVITY_LISTS: ActivityList[] = [
  videoList({
    path: 'liked',
    endpoint: 'likes',
    icon: ThumbsUp,
    title: 'activity.liked',
    emptyMessage: 'activity.likesEmpty',
    errorMessage: 'activity.likesError',
  }),
  videoList({
    path: 'disliked',
    endpoint: 'dislikes',
    icon: ThumbsDown,
    title: 'activity.disliked',
    emptyMessage: 'activity.dislikesEmpty',
    errorMessage: 'activity.dislikesError',
  }),
  videoList({
    path: 'watched',
    endpoint: 'watches',
    icon: History,
    title: 'activity.watched',
    emptyMessage: 'activity.watchedEmpty',
    errorMessage: 'activity.watchedError',
  }),
  channelList({
    path: 'subscriptions',
    icon: Users,
    title: 'activity.subscriptions',
    emptyMessage: 'activity.subscriptionsEmpty',
    errorMessage: 'activity.subscriptionsError',
  }),
]
