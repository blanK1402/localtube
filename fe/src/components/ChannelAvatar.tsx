import { Link } from 'react-router'

import { channelPagePath } from '../utils/channelUrl'
import { avatarUrl } from '../utils/cacheUrl'
import UserAvatar from './UserAvatar'
import './ChannelAvatar.css'

interface ChannelAvatarProps {
  /** YouTube id of the channel: its avatar is cached under it and its link is built from it. */
  channelId: string
  /** Name of the channel, for the text of the picture and its colored initial. */
  name: string
  /** Diameter in pixels. */
  size: number
}

/** Avatar of a channel that opens the channel page. */
function ChannelAvatar({ channelId, name, size }: ChannelAvatarProps) {
  return (
    <Link className="channel-avatar" to={channelPagePath(channelId)}>
      <UserAvatar name={name} avatar={avatarUrl(channelId)} size={size} />
    </Link>
  )
}

export default ChannelAvatar
