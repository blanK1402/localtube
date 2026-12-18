import { useEffect, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router'

import RelatedVideos from '../components/RelatedVideos'
import WatchInfo from '../components/WatchInfo'
import { useActiveUser } from '../context/useUser'
import { useFeed } from '../hooks/useFeed'
import VideoPlayer from '../player/VideoPlayer'
import { useMiniPlayerActions } from '../player/useMiniPlayer'
import { canMinimizeByDrag, revealBackdrop, whenBackdropCovered } from '../player/videoHandoff'
import type { SearchMode } from '../types/search'
import type { Video } from '../types/video'
import './WatchPage.css'

/** Nothing follows the end of a video: it stays on its last frame. */
const NOTHING = () => undefined

interface WatchPageProps {
  /** Video being played. */
  video: Video
  /** Plays another video on this page, from the side list. */
  onPlay: (video: Video) => void
  /** Filter of the side list, the one selected on the home page. */
  searchMode: SearchMode
}

/** Watch page, laid out like YouTube's: the player and the video details on the left, the side list on the right. */
function WatchPage({ video, onPlay, searchMode }: WatchPageProps) {
  const user = useActiveUser()
  // The side list follows the filter selected on the home page.
  const feed = useFeed({
    query: '',
    category: null,
    mode: searchMode,
    userId: user.id,
    format: 'video',
  })
  const navigate = useNavigate()
  const { minimize } = useMiniPlayerActions()

  const handleSwipeDown = (time: number, element: HTMLVideoElement, landing: Promise<void>): boolean => {
    if (!canMinimizeByDrag()) {
      return false
    }
    void whenBackdropCovered().then(() => navigate('/'))
    void landing.then(() => minimize(video, element.currentTime || time, element))
    return true
  }

  useLayoutEffect(() => revealBackdrop, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [video.video_id])

  useEffect(() => {
    const root = document.documentElement
    root.style.overscrollBehaviorY = 'contain'
    return () => {
      root.style.overscrollBehaviorY = ''
    }
  }, [])

  return (
    <div className="watch">
      <div className="watch__primary">
        <div className="watch__player">
          <VideoPlayer video={video} onEnded={NOTHING} onSwipeDown={handleSwipeDown} />
        </div>
        <WatchInfo video={video} />
      </div>

      <div className="watch__secondary">
        <RelatedVideos
          currentId={video.video_id}
          videos={feed.videos}
          loading={feed.loading}
          loadingMore={feed.loadingMore}
          hasMore={feed.hasMore}
          onLoadMore={feed.loadMore}
          onPlay={onPlay}
          onRemoved={feed.removeVideo}
        />
      </div>
    </div>
  )
}

export default WatchPage
