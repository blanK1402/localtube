import ChannelAvatar from '../components/ChannelAvatar'
import type { Video } from '../types/video'
import './PlayerInfo.css'

interface PlayerInfoProps {
  video: Video
  /** Shown while the video is paused, hidden while it plays. */
  visible: boolean
}

/** Channel and title of a long video, at the top of the player while it is paused. */
function PlayerInfo({ video, visible }: PlayerInfoProps) {
  return (
    <div className={visible ? 'player-info player-info--visible' : 'player-info'} aria-hidden={!visible}>
      <div className="player-info__row">
        {video.channel_id && (
          <span className="player-info__avatar">
            <ChannelAvatar channelId={video.channel_id} name={video.channel_title ?? ''} size={44} />
          </span>
        )}
        <div className="player-info__text">
          {video.channel_title && <p className="player-info__channel">{video.channel_title}</p>}
          <p className="player-info__title">{video.title}</p>
        </div>
      </div>
    </div>
  )
}

export default PlayerInfo
