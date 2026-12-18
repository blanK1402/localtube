import { useRef } from 'react'

import { useElementWidth } from '../hooks/useElementWidth'
import { useLongColumns } from '../hooks/useMediaQuery'
import type { Video } from '../types/video'
import { countColumns } from '../utils/countColumns'
import VideoCard from './VideoCard'
import VideoCardSkeleton from './VideoCardSkeleton'
import './VideoSection.css'

const GAP = 16
/** Long videos fill this many rows while they load. */
const LONG_ROWS = 2
const SHORT_WIDTH = 240
/** Shorts on a phone: narrower, so two fit in a row. */
const SHORT_PHONE_WIDTH = 150
/** Below this width of the page (phones), Shorts take SHORT_PHONE_WIDTH. */
const PHONE_MAX_WIDTH = 600

interface VideoSectionProps {
  /** Shown above the grid. */
  title?: string
  videos: Video[]
  /** `long` for regular videos, `short` for Shorts: they differ in card width and rows. */
  variant: 'long' | 'short'
  /** While the videos load, placeholders take the place of the cards. */
  loading?: boolean
  onPlay: (video: Video) => void
  /** Shows a delete button on the cards, see VideoCard. */
  onDelete?: (video: Video) => void
}

/** A titled block of video cards. */
function VideoSection(props: VideoSectionProps) {
  return props.variant === 'short' ? <ShortSection {...props} /> : <LongSection {...props} />
}

interface SectionFrameProps extends VideoSectionProps {
  /** The grid's own class and inline columns. */
  gridClassName: string
  gridColumns?: string
  slots: number
  sectionRef?: React.Ref<HTMLElement>
}

function SectionFrame({ title, videos, variant, loading = false, onPlay, onDelete, gridClassName, gridColumns, slots, sectionRef }: SectionFrameProps) {
  const isEmpty = !loading && videos.length === 0
  return (
    <section
      className={isEmpty ? 'video-section video-section--empty' : 'video-section'}
      ref={sectionRef}
      aria-busy={loading}
    >
      {!isEmpty && (
        <>
          {title && <h3 className="video-section__title">{title}</h3>}

          <div className={gridClassName} style={gridColumns ? { gridTemplateColumns: gridColumns } : undefined}>
            {loading
              ? Array.from({ length: slots }, (_, index) => <VideoCardSkeleton key={index} variant={variant} />)
              : videos.map((video) => (
                  <VideoCard key={video.video_id} video={video} onPlay={onPlay} onDelete={onDelete} />
                ))}
          </div>
        </>
      )}
    </section>
  )
}

/** Long videos: 4, 3, 2 or 1 columns, set by the window's width in the CSS alone. */
function LongSection(props: VideoSectionProps) {
  const columns = useLongColumns()
  return <SectionFrame {...props} gridClassName="video-section__grid video-section__grid--long" slots={columns * LONG_ROWS} />
}

/** Shorts (the activity pages): as many fixed-width cards as the section holds, so its own width is measured. */
function ShortSection(props: VideoSectionProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const width = useElementWidth(sectionRef)
  const shortWidth = width >= PHONE_MAX_WIDTH ? SHORT_WIDTH : SHORT_PHONE_WIDTH
  const columns = countColumns(width, shortWidth, GAP)
  // On a phone the Shorts share the row equally: two columns that fill the width.
  const gridColumns =
    shortWidth === SHORT_WIDTH ? `repeat(${columns}, ${shortWidth}px)` : `repeat(${columns}, minmax(0, 1fr))`
  return (
    <SectionFrame {...props} sectionRef={sectionRef} gridClassName="video-section__grid" gridColumns={gridColumns} slots={columns} />
  )
}

export default VideoSection
