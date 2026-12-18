import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import './VideoStatusBadge.css'

/** Status of a video in a list: a download status, `deleted`, or null when it was never downloaded. */
export type VideoStatus = Video['download_status']

const STATUS: Record<NonNullable<VideoStatus>, { label: MessageKey; tone: string }> = {
  ready: { label: 'downloads.statusReady', tone: 'ready' },
  downloading: { label: 'downloads.statusDownloading', tone: 'downloading' },
  queued: { label: 'downloads.statusQueued', tone: 'queued' },
  paused: { label: 'downloads.statusPaused', tone: 'queued' },
  failed: { label: 'downloads.statusFailed', tone: 'failed' },
  deleted: { label: 'management.stateDeleted', tone: 'muted' },
}

interface VideoStatusBadgeProps {
  status: VideoStatus
  /** Text in place of the default label of the status. */
  label?: string
}

/** Small label with the status of a video. Colours follow the status: accent, danger or muted. */
function VideoStatusBadge({ status, label }: VideoStatusBadgeProps) {
  const { t } = usePreferences()
  const entry = status === null ? { label: 'management.stateStored' as MessageKey, tone: 'muted' } : STATUS[status]
  return <span className={`video-badge video-badge--${entry.tone}`}>{label ?? t(entry.label)}</span>
}

export default VideoStatusBadge
