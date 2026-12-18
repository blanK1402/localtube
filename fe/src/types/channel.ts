/** A channel stored by the app, as the API returns it. */
export interface Channel {
  id: number
  /** Id of the channel on YouTube. */
  channel_id: string
  name: string
  url: string | null
  channel_avatar: string | null
  /** URL of its banner on YouTube. */
  channel_banner: string | null
}

/** A stored channel with its stats for the active account, as the channels list returns it. */
export interface ChannelListItem extends Channel {
  video_count: number
  /** Videos of the channel the account likes. */
  like_count: number
  /** Score from 0 to 1 for the account. */
  rate: number | null
  subscribed: boolean
  /** The category most of its long videos have; null when none has one. */
  category: string | null
}

