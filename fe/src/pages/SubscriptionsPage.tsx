import { Rss } from 'lucide-react'
import { useMemo, useState } from 'react'

import EmptyState from '../components/EmptyState'
import PageHeader from '../components/PageHeader'
import StatusMessage from '../components/StatusMessage'
import VideoSection from '../components/VideoSection'
import { useSubscriptionVideos } from '../hooks/useSubscriptionVideos'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import './SubscriptionsPage.css'

const DAY_MS = 24 * 60 * 60 * 1000

/** The groups of the page, newest first, by how long ago each video was published. */
const GROUPS: { key: MessageKey; maxDays: number }[] = [
  { key: 'subscriptions.today', maxDays: 1 },
  { key: 'subscriptions.week', maxDays: 7 },
  { key: 'subscriptions.month', maxDays: 31 },
  { key: 'subscriptions.older', maxDays: Infinity },
]

function groupByAge(videos: Video[], now: number): { key: MessageKey; videos: Video[] }[] {
  const groups = GROUPS.map((group) => ({ key: group.key, videos: [] as Video[] }))
  for (const video of videos) {
    const published = video.published_at ? Date.parse(video.published_at) : NaN
    const days = Number.isNaN(published) ? Infinity : (now - published) / DAY_MS
    const index = GROUPS.findIndex((group) => days < group.maxDays)
    groups[index === -1 ? GROUPS.length - 1 : index].videos.push(video)
  }
  return groups.filter((group) => group.videos.length > 0)
}

/** What the followed channels published and is downloaded, newest first, as YouTube's Subscriptions. */
function SubscriptionsPage({ onPlay }: { onPlay: (video: Video) => void }) {
  const { t } = usePreferences()
  const { videos, loading, error } = useSubscriptionVideos({ limit: 120 })
  // The moment the page opened: the groups do not move while it is open.
  const [now] = useState(() => Date.now())
  const groups = useMemo(() => groupByAge(videos, now), [videos, now])

  return (
    <section className="subscriptions">
      <PageHeader title={t('subscriptions.title')} icon={Rss} subtitle={t('subscriptions.subtitle')} />
      {error && <StatusMessage error>{t('subscriptions.error')}</StatusMessage>}
      {loading && <VideoSection videos={[]} variant="long" loading onPlay={onPlay} />}
      {!loading && !error && videos.length === 0 && (
        <EmptyState icon={Rss} title={t('subscriptions.empty')}>
          {t('subscriptions.emptyHint')}
        </EmptyState>
      )}
      {groups.map((group) => (
        <VideoSection key={group.key} title={t(group.key)} videos={group.videos} variant="long" onPlay={onPlay} />
      ))}
    </section>
  )
}

export default SubscriptionsPage
