import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { channelPagePath } from '../utils/channelUrl'
import ChannelAvatar from './ChannelAvatar'
import './ChannelRow.css'

interface ChannelRowProps {
  name: string
  /** YouTube id of the channel. */
  channelId: string
  /** Line under the name, such as the number of videos. */
  meta?: ReactNode
  /** Before the avatar, for example a checkbox. */
  leading?: ReactNode
  /** After the text, for example a button. */
  trailing?: ReactNode
  /** Diameter of the avatar in pixels. */
  avatarSize?: number
  /** Marks the row as chosen. */
  selected?: boolean
}

/** A channel in a list: its avatar, its name and a line of metadata. */
function ChannelRow({
  name,
  channelId,
  meta,
  leading,
  trailing,
  avatarSize = 44,
  selected = false,
}: ChannelRowProps) {
  return (
    <li className={selected ? 'channel-row channel-row--selected' : 'channel-row'}>
      {leading}
      <ChannelAvatar channelId={channelId} name={name} size={avatarSize} />
      <div className="channel-row__info">
        <Link className="channel-row__name" to={channelPagePath(channelId)}>
          {name}
        </Link>
        {meta && <span className="channel-row__meta">{meta}</span>}
      </div>
      {trailing}
    </li>
  )
}

export default ChannelRow
