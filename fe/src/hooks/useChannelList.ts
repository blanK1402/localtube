import { useActiveUser } from '../context/useUser'
import type { ChannelListItem } from '../types/channel'
import { useApiResource } from './useApiResource'

interface ChannelList {
  /** Every stored channel, each with the active account's rate and whether it follows it. */
  channels: ChannelListItem[]
  /** The list of the active account is still being requested. */
  loading: boolean
  error: boolean
  /** Asks for the list again, keeping the current one on screen meanwhile. */
  reload: () => void
}

/** The stored channels, with the stats and subscription of the active account. */
export function useChannelList(): ChannelList {
  const userId = useActiveUser().id
  const { data, loading, error, reload } = useApiResource<ChannelListItem[]>(`/channels?user_id=${userId}`)

  return { channels: data ?? [], loading, error, reload }
}
