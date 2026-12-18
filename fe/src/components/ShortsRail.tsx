import { Zap } from 'lucide-react'

import type { Video } from '../types/video'
import { Rail, RailItem } from './Rail'
import VideoCard from './VideoCard'
import './ShortsRail.css'

interface ShortsRailProps {
  title: string
  videos: Video[]
  onPlay: (video: Video) => void
  /** Shows a delete button on the cards, see VideoCard. */
  onDelete?: (video: Video) => void
}

/** A titled row of Shorts (9:16 cards with their title over the picture) that slides sideways. */
function ShortsRail({ title, videos, onPlay, onDelete }: ShortsRailProps) {
  return (
    <section className="shorts-rail">
      <h3 className="shorts-rail__title">
        <Zap size={20} strokeWidth={2} aria-hidden="true" />
        {title}
      </h3>
      <Rail label={title} itemWidth="clamp(140px, 16vw, 200px)">
        {videos.map((video) => (
          <RailItem key={video.video_id}>
            <VideoCard video={video} onPlay={onPlay} onDelete={onDelete} />
          </RailItem>
        ))}
      </Rail>
    </section>
  )
}

export default ShortsRail
