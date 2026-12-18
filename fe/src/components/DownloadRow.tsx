import { Pause, Play, RotateCcw, Trash2 } from 'lucide-react'
import { Link } from 'react-router'

import { usePreferences } from '../preferences/usePreferences'
import type { DownloadProgress } from '../services/downloads'
import type { Video } from '../types/video'
import { formatDuration } from '../utils/formatDuration'
import ProgressDetails from './DownloadProgressDetails'
import IconButton from './IconButton'
import VideoRow from './VideoRow'
import VideoStatusBadge from './VideoStatusBadge'
import './DownloadsModule.css'

interface DownloadRowProps {
  video: Video
  progress: DownloadProgress | undefined
  /** Its action has been sent and not answered yet: the action button spins. */
  pending?: boolean
  onRemove: (video: Video) => void
  onPause: (video: Video) => void
  onResume: (video: Video) => void
  onRetry: (video: Video) => void
  /** Shows a box to choose the row, for bulk actions. */
  selection?: { selected: boolean; onToggle: () => void }
}

/** One download: thumbnail, title, status, progress while it runs, and its actions. */
function DownloadRow({ video, progress, pending = false, onRemove, onPause, onResume, onRetry, selection }: DownloadRowProps) {
  const { t } = usePreferences()
  const status = video.download_status ?? 'failed'

  const actions = (
    <>
      {status === 'ready' && (
        <Link
          to={`/watch?v=${encodeURIComponent(video.video_id)}`}
          className="icon-button"
          aria-label={t('downloads.play')}
          title={t('downloads.play')}
        >
          <Play size={18} strokeWidth={2} aria-hidden="true" />
        </Link>
      )}
      {(status === 'queued' || status === 'downloading') && (
        <IconButton label={t('downloads.pause', { title: video.title })} loading={pending} onClick={() => onPause(video)}>
          <Pause size={18} strokeWidth={2} aria-hidden="true" />
        </IconButton>
      )}
      {status === 'paused' && (
        <IconButton label={t('downloads.resume', { title: video.title })} loading={pending} onClick={() => onResume(video)}>
          <Play size={18} strokeWidth={2} aria-hidden="true" />
        </IconButton>
      )}
      {status === 'failed' && (
        <IconButton label={t('downloads.retry', { title: video.title })} loading={pending} onClick={() => onRetry(video)}>
          <RotateCcw size={18} strokeWidth={2} aria-hidden="true" />
        </IconButton>
      )}
      <IconButton label={t('downloads.delete', { title: video.title })} danger disabled={pending} onClick={() => onRemove(video)}>
        <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
      </IconButton>
    </>
  )

  return (
    <VideoRow
      videoId={video.video_id}
      title={video.title}
      selected={selection?.selected}
      format={video.format}
      onClick={selection ? selection.onToggle : undefined}
      selection={selection && { checked: selection.selected, label: t('downloads.selectVideo', { title: video.title }) }}
      meta={
        <>
          <VideoStatusBadge status={video.download_status} />
          {video.duration_seconds ? <span>{formatDuration(video.duration_seconds)}</span> : null}
        </>
      }
      trailing={actions}
    >
      {status === 'downloading' && <ProgressDetails progress={progress} />}
    </VideoRow>
  )
}

export default DownloadRow
