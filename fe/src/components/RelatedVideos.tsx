import { Film } from 'lucide-react'

import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useVideoDeletion } from '../hooks/useVideoDeletion'
import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import VideoCard from './VideoCard'
import EmptyState from './EmptyState'
import './RelatedVideos.css'

interface RelatedVideosProps {
  /** YouTube id of the video being watched, which is left out of the list. */
  currentId: string
  /** Every video loaded so far, in the order of the feed. The feed is long videos only. */
  videos: Video[]
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  /** Requests the next page; the list asks for it as the reader scrolls down. */
  onLoadMore: () => void
  onPlay: (video: Video) => void
  /** Called with the database id of a video the reader deleted, so the feed drops it. */
  onRemoved: (id: number) => void
}

/** Side list of the watch page: the feed as an endless list. */
function RelatedVideos({
  currentId,
  videos,
  loading,
  loadingMore,
  hasMore,
  onLoadMore,
  onPlay,
  onRemoved,
}: RelatedVideosProps) {
  const { t } = usePreferences()
  const others = videos.filter((video) => video.video_id !== currentId)
  const deletion = useVideoDeletion(onRemoved)
  const sentinel = useInfiniteScroll(onLoadMore, hasMore && !loading && !loadingMore)
  const empty = !loading && !hasMore && others.length === 0

  return (
    <aside className="related">
      {empty && <EmptyState compact icon={Film} title={t('related.empty')} />}

      <ul className="related__list">
        {others.map((video) => (
          <li key={video.video_id}>
            <VideoCard video={video} onPlay={onPlay} onDelete={deletion.requestDelete} />
          </li>
        ))}
      </ul>

      <div ref={sentinel} aria-hidden="true" />

      {deletion.dialog}
    </aside>
  )
}

export default RelatedVideos
