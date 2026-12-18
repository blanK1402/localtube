import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Link } from 'react-router'

import type { MessageKey } from '../i18n'
import { useDownloadProgress } from '../hooks/useDownloadProgress'
import { useVideoMeta } from '../hooks/useVideoMeta'
import { useWatchPosition } from '../hooks/useWatchPositions'
import { usePreferences } from '../preferences/usePreferences'
import { VIDEO_FORMAT, type Video } from '../types/video'
import { channelPagePath } from '../utils/channelUrl'
import ChannelAvatar from './ChannelAvatar'
import VideoDownloadButton from './VideoDownloadButton'
import VideoStateIcon from './VideoStateIcon'
import VideoThumbnailButton from './VideoThumbnailButton'
import './VideoCard.css'

/** What the state icon says, for each download status (`online`: never downloaded). */
const STATE_LABELS: Record<NonNullable<Video['download_status']> | 'online', MessageKey> = {
  ready: 'video.storedLocal',
  downloading: 'video.downloadingLocal',
  queued: 'downloads.statusQueued',
  paused: 'downloads.statusPaused',
  failed: 'downloads.statusFailed',
  deleted: 'video.online',
  online: 'video.online',
}

interface VideoCardProps {
  video: Video
  onPlay: (video: Video) => void
  /** Shows the title and the channel (avatar and name) under the thumbnail. */
  showInfo?: boolean
  /** Shows the channel avatar and name. */
  showChannel?: boolean
  /** Shows the download state as a small icon over the picture. */
  showStorage?: boolean
  /** Shows how far the account watched the video, as a line along the bottom of the thumbnail. */
  showProgress?: boolean
  /** Shows the delete button in the card, which asks to delete the video. Disabled when the rules do not allow it now. */
  onDelete?: (video: Video) => void
  /** Thumbnail instead of the YouTube one, such as the one of a local video. */
  thumbnailSrc?: string
}

/** Card of a video, with the thumbnail, the title, the channel and the metadata. */
function VideoCard({
  video,
  onPlay,
  showInfo = true,
  showChannel = true,
  showStorage = true,
  showProgress = true,
  onDelete,
  thumbnailSrc,
}: VideoCardProps) {
  const withChannel = showInfo && showChannel
  const { t } = usePreferences()
  const { duration, publishedAt, views } = useVideoMeta(video)
  const watchedSeconds = useWatchPosition(video)
  // The status comes from the list as it was loaded; a download started or finished since then is followed here.
  const [started, setStarted] = useState(false)
  const listed = started && video.download_status === null ? 'queued' : video.download_status
  const live = useDownloadProgress(video.id, listed === 'queued' || listed === 'downloading')
  const status: Video['download_status'] = live.finished ? 'ready' : live.running ? 'downloading' : listed

  const isShort = video.format === VIDEO_FORMAT.SHORT
  // A Short shows only its title, over the bottom of the picture: no channel, no details.
  const withBody = !isShort
  const progress =
    video.duration_seconds && watchedSeconds > 0
      ? Math.min(100, (watchedSeconds / video.duration_seconds) * 100)
      : 0
  const stateLabel = t(STATE_LABELS[status ?? 'online'])
  // The rules allow deleting a downloaded video or a stored one that was never downloaded.
  const canDelete = video.download_status === null || video.download_status === 'ready'
  // The download button sits at the foot of the card, next to the title. A video already stored or
  // queued shows it disabled.
  const canDownload = !thumbnailSrc && Boolean(video.url) && withBody

  return (
    <article
      className={[isShort ? 'video-card video-card--short' : 'video-card', onDelete ? 'video-card--with-delete' : '']
        .filter(Boolean)
        .join(' ')}
      data-video-id={video.video_id}
    >
      <VideoThumbnailButton
        video={video}
        onPlay={onPlay}
        className="video-card__thumbnail"
        imageClassName="video-card__image"
        thumbnailSrc={thumbnailSrc}
        // The title button below plays the same video, so the thumbnail is not a second stop.
        secondary={showInfo && withBody}
      >
        {showProgress && progress > 0 && (
          <span className="video-card__progress" aria-hidden="true">
            <span className="video-card__progress-bar" style={{ width: `${progress}%` }} />
          </span>
        )}
        {duration && !isShort && <span className="video-card__duration">{duration}</span>}
        {showStorage && <VideoStateIcon status={status} label={stateLabel} percent={live.percent} />}
        {isShort && showInfo && <span className="video-card__short-title">{video.title}</span>}
      </VideoThumbnailButton>
      {/* A sibling of the thumbnail, which is a button itself: the button sits over its top-right corner,
          shown on hover (always on touch screens). */}
      {onDelete && (
        <div className="video-card__actions">
          <button
            type="button"
            className="video-card__delete"
            title={t('home.deleteVideo')}
            aria-label={t('home.deleteVideo')}
            disabled={!canDelete}
            onClick={() => onDelete(video)}
          >
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      {withBody && (
      <div className="video-card__body">
        {withChannel && video.channel_id && (
          <ChannelAvatar channelId={video.channel_id} name={video.channel_title ?? ''} size={36} />
        )}

        <div className="video-card__info">
          {showInfo && (
            <button
              type="button"
              className="video-card__title"
              onClick={() => onPlay(video)}
            >
              {video.title}
            </button>
          )}

          {withChannel && video.channel_id && (
            <Link className="video-card__channel" to={channelPagePath(video.channel_id)}>
              {video.channel_title}
            </Link>
          )}

          <p className="video-card__meta">
            {views}
            {publishedAt && <> &middot; {publishedAt}</>}
          </p>
        </div>

        {canDownload && <VideoDownloadButton video={video} disabled={status !== null} onStarted={() => setStarted(true)} />}

      </div>
      )}
    </article>
  )
}

export default VideoCard
