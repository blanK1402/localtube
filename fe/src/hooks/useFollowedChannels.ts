import { useActiveUser } from '../context/useUser'
import type { Channel } from '../types/channel'
import { useApiResource } from './useApiResource'

interface FollowedChannels {
  channels: Channel[]
  /** The list of the active account is still being requested. */
  loading: boolean
  error: boolean
}

/** The channels the active account follows. */
export function useFollowedChannels(): FollowedChannels {
  const userId = useActiveUser().id
  const { data, loading, error } = useApiResource<Channel[]>(`/users/${userId}/follows`)

  return { channels: data ?? [], loading, error }
}
