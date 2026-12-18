import { useRef } from 'react'

import { useWheelScroll } from '../hooks/useWheelScroll'
import type { Video } from '../types/video'
import VideoCard from './VideoCard'
import './ContinueWatching.css'

/** Width of each card in the row, in pixels. */
const CARD_WIDTH = 320

interface ContinueWatchingProps {
  title: string
  videos: Video[]
  onPlay: (video: Video) => void
  /** Shows the delete button on the cards, see VideoCard. */
  onDelete?: (video: Video) => void
}

/** Horizontal row of long videos left in progress. Scrolls sideways. */
function ContinueWatching({ title, videos, onPlay, onDelete }: ContinueWatchingProps) {
  const row = useRef<HTMLUListElement>(null)
  useWheelScroll(row)
  return (
    <section className="continue-watching">
      <h3 className="continue-watching__title">{title}</h3>
      <ul className="continue-watching__row" ref={row}>
        {videos.map((video) => (
          <li key={video.video_id} className="continue-watching__item" style={{ width: CARD_WIDTH }}>
            <VideoCard video={video} onPlay={onPlay} onDelete={onDelete} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export default ContinueWatching
