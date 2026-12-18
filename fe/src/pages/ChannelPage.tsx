import { Film } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'

import EmptyState from '../components/EmptyState'
import StatusMessage from '../components/StatusMessage'
import SubscribeButton from '../components/SubscribeButton'
import TabBar from '../components/TabBar'
import UserAvatar from '../components/UserAvatar'
import VideoSection from '../components/VideoSection'
import { useActiveUser } from '../context/useUser'
import { useApiResource } from '../hooks/useApiResource'
import { useFeed } from '../hooks/useFeed'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useVideoDeletion } from '../hooks/useVideoDeletion'
import { usePreferences } from '../preferences/usePreferences'
import { apiFetch } from '../services/api'
import type { ChannelListItem } from '../types/channel'
import type { Video } from '../types/video'
import { avatarUrl, bannerUrl } from '../utils/cacheUrl'
import './ChannelPage.css'
import NotFoundPage from './NotFoundPage'

/** The two tabs: long videos, and Shorts. */
type ChannelTab = 'videos' | 'shorts'

interface ChannelPageProps {
  onPlay: (video: Video) => void
}

/**
 * A channel's page, `/channels/:channelId`, laid out like the channel page of YouTube: banner, avatar,
 * name and counts, then the stored videos of the channel in two tabs, long videos and Shorts.
 */
function ChannelPage({ onPlay }: ChannelPageProps) {
  const { t } = usePreferences()
  const userId = useActiveUser().id
  // The YouTube id of the channel: the links of the app carry it.
  const youtubeId = useParams().channelId ?? ''
  const channels = useApiResource<ChannelListItem[]>(`/channels?user_id=${userId}`)
  const channel = channels.data?.find((item) => item.channel_id === youtubeId)
  const [tab, setTab] = useState<ChannelTab>('videos')
  const [bannerFailed, setBannerFailed] = useState(false)

  const { videos, loading, loadingMore, hasMore, error, loadMore, removeVideo } = useFeed({
    query: '',
    category: null,
    mode: 'offline',
    userId,
    format: tab === 'shorts' ? 'short' : 'video',
    channelYoutubeId: youtubeId,
  })
  const deletion = useVideoDeletion(removeVideo)
  const [subscribing, setSubscribing] = useState(false)

  // Subscribing is the same follow the watch page sends. The list is read again after the answer,
  // so the button shows the state the server kept.
  const toggleSubscribe = () => {
    if (!channel || subscribing) {
      return
    }
    setSubscribing(true)
    apiFetch(`/users/${userId}/follows/${channel.id}`, { method: channel.subscribed ? 'DELETE' : 'POST' })
      .catch(() => undefined)
      .finally(() => {
        setSubscribing(false)
        channels.reload()
      })
  }
  const sentinel = useInfiniteScroll(loadMore, hasMore && !loading && !loadingMore)

  const showBanner = channel?.channel_banner != null && !bannerFailed
  const hue = channel ? [...channel.name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360 : 0
  const tabs = [
    { id: 'videos' as const, label: t('channelPage.tabVideos') },
    { id: 'shorts' as const, label: t('channelPage.tabShorts') },
  ]

  // A channel that is not stored does not exist for the app: its page is the 404 page.
  if (channels.data && !channel) {
    return <NotFoundPage />
  }

  return (
    <section className="channel-page">
      {channels.error && (
        <StatusMessage error role="alert" onRetry={channels.reload}>
          {t('channelPage.loadFailed')}
        </StatusMessage>
      )}

      {channel && (
        <>
          <header className="channel-page__header">
            <div
              className="channel-page__banner"
              style={{ backgroundImage: `linear-gradient(135deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 50% 18%))` }}
            >
              {showBanner && (
                <img src={bannerUrl(channel.channel_id)} alt="" onError={() => setBannerFailed(true)} />
              )}
            </div>
            <div className="channel-page__identity">
              <div className="channel-page__avatar">
                <UserAvatar name={channel.name} avatar={avatarUrl(channel.channel_id)} size={112} />
              </div>
              <div className="channel-page__text">
                <h1 className="channel-page__name">{channel.name}</h1>
                <p className="channel-page__meta">
                  {t('channels.videos', { count: channel.video_count })}
                  <span aria-hidden="true"> · </span>
                  {t('channels.likes', { count: channel.like_count })}
                </p>
                <SubscribeButton
                  className="channel-page__subscribe"
                  subscribed={channel.subscribed}
                  onToggle={toggleSubscribe}
                />
              </div>
            </div>
          </header>

          <TabBar idPrefix="channel" tabs={tabs} value={tab} onChange={setTab} />

          {error && <StatusMessage error role="alert">{t('channelPage.loadFailed')}</StatusMessage>}
          {!loading && !error && videos.length === 0 && (
            <EmptyState icon={Film} title={t('channelPage.empty')} />
          )}

          <VideoSection
            variant={tab === 'shorts' ? 'short' : 'long'}
            videos={videos}
            loading={loading}
            onPlay={onPlay}
            onDelete={deletion.requestDelete}
          />
          <div ref={sentinel} aria-hidden="true" />
          {deletion.dialog}
        </>
      )}
    </section>
  )
}

export default ChannelPage
