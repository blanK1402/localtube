import { ArrowDown, CircleAlert, Clock, Cloud, HardDrive, Pause } from 'lucide-react'

import type { VideoStatus } from './VideoStatusBadge'
import './VideoStateIcon.css'

const ICONS = {
  ready: HardDrive,
  downloading: ArrowDown,
  queued: Clock,
  paused: Pause,
  failed: CircleAlert,
  online: Cloud,
} as const

type State = keyof typeof ICONS

function stateOf(status: VideoStatus): State {
  return status === null || status === 'deleted' ? 'online' : status
}

interface VideoStateIconProps {
  status: VideoStatus
  /** What the icon says: its tooltip and accessible name. */
  label: string
  /** While downloading: how far it is, 0 to 100. Without it the ring turns. */
  percent?: number | null
}

const RING_RADIUS = 11
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** A small round icon over the picture of a card: stored here, downloading, waiting, paused, failed or only online. */
function VideoStateIcon({ status, label, percent = null }: VideoStateIconProps) {
  const state = stateOf(status)
  const Icon = ICONS[state]
  const ring = state === 'downloading'
  return (
    <span
      className={`video-state video-state--${state}`}
      role="img"
      title={percent === null ? label : `${label} ${percent}%`}
      aria-label={percent === null ? label : `${label} ${percent}%`}
    >
      {ring && (
        <svg
          className={percent === null ? 'video-state__ring video-state__ring--unknown' : 'video-state__ring'}
          viewBox="0 0 26 26"
          aria-hidden="true"
        >
          <circle className="video-state__track" cx="13" cy="13" r={RING_RADIUS} />
          <circle
            className="video-state__arc"
            cx="13"
            cy="13"
            r={RING_RADIUS}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - (percent ?? 25) / 100)}
          />
        </svg>
      )}
      <Icon size={ring ? 11 : 14} strokeWidth={2.2} aria-hidden="true" />
    </span>
  )
}

export default VideoStateIcon
