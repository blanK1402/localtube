import { useMemo } from 'react'

import { useActiveUser } from '../context/useUser'
import type { Video } from '../types/video'
import { useApiResource } from './useApiResource'

interface SubscriptionVideos {
  videos: Video[]
  loading: boolean
  error: boolean
}

/**
 * The downloaded long videos of the channels the active account follows, newest published first.
 * `unwatched` keeps only the ones the account has not opened: the "new" ones.
 */
export function useSubscriptionVideos({ unwatched = false, limit = 60 }: { unwatched?: boolean; limit?: number } = {}): SubscriptionVideos {
  const userId = useActiveUser().id
  const params = new URLSearchParams({
    followed_by: String(userId),
    status: 'ready',
    format: 'video',
    sort: 'date',
    limit: String(limit),
  })
  if (unwatched) params.set('unwatched_by', String(userId))
  const { data, loading, error } = useApiResource<Video[]>(`/videos?${params}`)
  return { videos: data ?? [], loading, error }
}

/** The YouTube ids of the followed channels that have new videos: the sidebar marks them with a dot. */
export function useChannelsWithNews(): Set<string> {
  const { videos } = useSubscriptionVideos({ unwatched: true, limit: 100 })
  return useMemo(() => new Set(videos.map((video) => video.channel_id).filter((id): id is string => id !== null)), [videos])
}
