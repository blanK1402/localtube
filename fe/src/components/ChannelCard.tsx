import type { MouseEvent } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import type { ChannelListItem } from '../types/channel'
import ChannelAvatar from './ChannelAvatar'
import SelectMark from './SelectMark'
import './ChannelCard.css'

interface ChannelCardProps {
  channel: ChannelListItem
  /** The list is in select mode: touching the card chooses it. */
  selecting: boolean
  selected: boolean
  onToggleSelected: () => void
}

/**
 * A channel of the channels list, as a compact card: the avatar with the name and counts beside it, and the
 * rate in a bar under them. Touching the card chooses the channel; the avatar opens the channel page.
 */
function ChannelCard({ channel, selecting, selected, onToggleSelected }: ChannelCardProps) {
  const { t } = usePreferences()
  const percent = channel.rate === null ? null : Math.round(channel.rate * 100)

  const handleClick = (event: MouseEvent<HTMLLIElement>) => {
    // The avatar is a link to the channel: following it is not a choice.
    if (!selecting || (event.target as Element).closest('a')) {
      return
    }
    onToggleSelected()
  }

  return (
    <li className={selected ? 'channel-card channel-card--selected' : 'channel-card'} onClick={handleClick}>
      {/* The checkbox is kept for the keyboard and the screen readers; the card is the target. */}
      <input
        className="channel-card__pick-input"
        type="checkbox"
        tabIndex={selecting ? 0 : -1}
        checked={selected}
        aria-label={channel.name}
        onChange={onToggleSelected}
        onClick={(event) => event.stopPropagation()}
      />

      <div className="channel-card__main">
        <ChannelAvatar channelId={channel.channel_id} name={channel.name} size={56} />
        <div className="channel-card__info">
          <span className="channel-card__name" title={channel.name}>
            {channel.name}
          </span>
          <p className="channel-card__meta">
            {t('channels.videos', { count: channel.video_count })}
            <span aria-hidden="true"> · </span>
            {t('channels.likes', { count: channel.like_count })}
          </p>
        </div>
        {selecting && <SelectMark checked={selected} className="channel-card__check" />}
      </div>

      <div className="channel-card__rate">
        {percent === null ? (
          <span className="channel-card__rate-none">{t('channels.noRate')}</span>
        ) : (
          <>
            <span className="channel-card__rate-track" aria-hidden="true">
              <span className="channel-card__rate-fill" style={{ width: `${percent}%` }} />
            </span>
            <span className="channel-card__rate-value" title={t('channels.rate', { value: `${percent}%` })}>
              {percent}%
            </span>
          </>
        )}
      </div>
    </li>
  )
}

export default ChannelCard
