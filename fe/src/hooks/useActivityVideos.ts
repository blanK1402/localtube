import { useActiveUser } from '../context/useUser'
import type { Video } from '../types/video'
import { useApiResource } from './useApiResource'

/** Lists of the activity that come from `/users/<id>/<endpoint>`. */
export type ActivityVideoList = 'likes' | 'dislikes' | 'watches'

interface ActivityVideos {
  videos: Video[]
  loading: boolean
  error: boolean
}

/** The videos of one list of the active account. */
export function useActivityVideos(endpoint: ActivityVideoList): ActivityVideos {
  const userId = useActiveUser().id
  const { data, loading, error } = useApiResource<Video[]>(`/users/${userId}/${endpoint}`)

  return { videos: data ?? [], loading, error }
}
