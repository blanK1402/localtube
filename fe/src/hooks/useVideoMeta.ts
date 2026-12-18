import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import { formatDuration } from '../utils/formatDuration'
import { formatPublishedAt } from '../utils/formatPublishedAt'
import { formatViewCount } from '../utils/formatViewCount'

/** The texts a video card shows about its video, already formatted in the app's language. */
export function useVideoMeta(video: Video) {
  const { language, t } = usePreferences()

  return {
    duration: formatDuration(video.duration_seconds),
    publishedAt: formatPublishedAt(video.published_at, language),
    views: formatViewCount(video.view_count, language, t),
  }
}
