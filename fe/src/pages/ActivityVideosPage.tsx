import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'

import { NoResults } from '../components/EmptyState'
import SearchField from '../components/SearchField'
import SegmentedControl from '../components/SegmentedControl'
import SortControl, { type SortDirection, type SortField } from '../components/SortControl'
import { usePersistedState } from '../hooks/usePersistedState'
import { usePreferences } from '../preferences/usePreferences'
import { oneOf } from '../utils/oneOf'
import { normalize } from '../utils/normalize'
import {
  ACTIVITY_SORT_KEYS,
  ACTIVITY_SORT_LABELS,
  defaultActivityDirection,
  sortActivityVideos,
  type ActivitySortKey,
} from '../utils/activitySort'

import VideoSection from '../components/VideoSection'
import { useActivityVideos, type ActivityVideoList } from '../hooks/useActivityVideos'
import type { MessageKey } from '../i18n'
import type { Video } from '../types/video'
import { splitVideos } from '../utils/splitVideos'
import ActivityListShell from './ActivityListShell'

const FORMATS = ['all', 'video', 'short'] as const
type FormatFilter = (typeof FORMATS)[number]
const DIRECTIONS = ['asc', 'desc'] as const

interface ActivityVideosPageProps {
  icon: LucideIcon
  endpoint: ActivityVideoList
  emptyMessage: MessageKey
  errorMessage: MessageKey
  onPlay: (video: Video) => void
}

/** A list of videos of the activity: long videos first, then the Shorts. */
function ActivityVideosPage({ icon, endpoint, emptyMessage, errorMessage, onPlay }: ActivityVideosPageProps) {
  const { videos, loading, error } = useActivityVideos(endpoint)
  const { t } = usePreferences()
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<FormatFilter>('all')
  const [sortKey, setSortKey] = usePersistedState<ActivitySortKey>(`activity.${endpoint}.sort`, 'recent', oneOf(ACTIVITY_SORT_KEYS))
  const [direction, setDirection] = usePersistedState<SortDirection>(`activity.${endpoint}.direction`, 'desc', oneOf(DIRECTIONS))
  const fields: SortField<ActivitySortKey>[] = ACTIVITY_SORT_KEYS.map((key) => ({ key, label: t(ACTIVITY_SORT_LABELS[key]) }))

  const needle = normalize(query.trim())
  const filtered = videos.filter(
    (video) =>
      (format === 'all' || video.format === format) &&
      (!needle || normalize(`${video.title} ${video.channel_title ?? ''}`).includes(needle)),
  )
  const { longVideos, shortVideos } = splitVideos(sortActivityVideos(filtered, sortKey, direction))

  return (
    <ActivityListShell
      icon={icon}
      count={videos.length}
      loading={loading}
      error={error}
      emptyMessage={emptyMessage}
      errorMessage={errorMessage}
    >
      <div className="activity__toolbar">
        <SearchField className="activity__search" value={query} placeholder={t('activity.filterPlaceholder')} onChange={setQuery} />
        <SegmentedControl<FormatFilter>
          label={t('activity.formatLabel')}
          variant="chips"
          value={format}
          onChange={setFormat}
          options={[
            { value: 'all', label: t('activity.formatAll') },
            { value: 'video', label: t('activity.formatVideos') },
            { value: 'short', label: t('activity.formatShorts') },
          ]}
        />
        <SortControl
          value={{ key: sortKey, direction }}
          fields={fields}
          label={t('activity.sortLabel')}
          directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
          onChange={(next) => {
            setSortKey(next.key)
            setDirection(next.key === sortKey ? next.direction : defaultActivityDirection(next.key))
          }}
        />
      </div>

      {filtered.length === 0 && videos.length > 0 && (
        <NoResults
          query={query}
          onClear={() => {
            setQuery('')
            setFormat('all')
          }}
        />
      )}

      {(loading || longVideos.length > 0) && <VideoSection videos={longVideos} variant="long" loading={loading} onPlay={onPlay} />}
      {shortVideos.length > 0 && <VideoSection videos={shortVideos} variant="short" onPlay={onPlay} />}
    </ActivityListShell>
  )
}

export default ActivityVideosPage
