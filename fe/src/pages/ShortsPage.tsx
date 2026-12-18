import { Zap } from 'lucide-react'
import { Navigate } from 'react-router'

import EmptyState from '../components/EmptyState'
import StatusMessage from '../components/StatusMessage'
import { useApiResource } from '../hooks/useApiResource'
import { useActiveUser } from '../context/useUser'
import ShortsPlayer from '../player/ShortsPlayer'
import { usePreferences } from '../preferences/usePreferences'
import { VIDEO_FORMAT, type Video } from '../types/video'
import NotFoundPage from './NotFoundPage'
import { VIDEO_PARAM, WATCH_PATH, useRouteVideo } from './WatchRoute'
import './ShortsPage.css'

/** Shorts the feed asks for. The tab plays the first one. */
const FEED_LIMIT = 10

interface ShortsPageProps {
  /** Plays another video: a Short opens here, and a long video on the watch page. */
  onPlay: (video: Video) => void
}

/** The Shorts tab with no Short open: plays the first Short of the account's Shorts feed. */
function ShortsFeed({ onPlay }: ShortsPageProps) {
  const { t } = usePreferences()
  const userId = useActiveUser().id
  const feed = useApiResource<Video[]>(
    `/videos/feed?user_id=${userId}&format=short&status=ready&limit=${FEED_LIMIT}`,
  )

  if (feed.loading) {
    return null
  }
  if (feed.error) {
    return (
      <StatusMessage variant="empty" error role="alert" onRetry={feed.reload}>
        {t('shorts.loadError')}
      </StatusMessage>
    )
  }
  const first = feed.data?.[0]
  if (!first) {
    return <EmptyState icon={Zap} title={t('shorts.noNext')} />
  }
  return <ShortsPlayer video={first} onPlay={onPlay} />
}

/**
 * Shorts page, `/shorts`. With `?v=<id>` the Short given plays here; without it, the first Short
 * of the feed does. Shorts never play on the watch route.
 */
function ShortsPage({ onPlay }: ShortsPageProps) {
  const { videoId, video, failed, notFound } = useRouteVideo()

  if (videoId) {
    if (notFound) {
      return <NotFoundPage />
    }
    if (failed) {
      return <Navigate to="/shorts" replace />
    }
    if (!video) {
      return null
    }
    if (video.format !== VIDEO_FORMAT.SHORT) {
      return <Navigate to={`${WATCH_PATH}?${VIDEO_PARAM}=${encodeURIComponent(video.video_id)}`} replace state={{ video }} />
    }
    return <ShortsPlayer video={video} onPlay={onPlay} />
  }

  return <ShortsFeed onPlay={onPlay} />
}

export default ShortsPage
