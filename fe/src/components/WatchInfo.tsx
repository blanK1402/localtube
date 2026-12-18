import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import ChannelAvatar from './ChannelAvatar'
import ReactionPill from './ReactionPill'
import SubscribeButton from './SubscribeButton'
import { useVideoActions } from '../hooks/useVideoActions'
import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import { categoryLabel } from '../utils/categoryLabel'
import { channelPagePath } from '../utils/channelUrl'
import { formatPublishedAt } from '../utils/formatPublishedAt'
import { formatViewCount } from '../utils/formatViewCount'
import { joinDot } from '../utils/joinDot'
import './WatchInfo.css'

interface WatchInfoProps {
  video: Video
}

/** Title, channel, actions and description of the video shown on the watch page. */
function WatchInfo({ video }: WatchInfoProps) {
  const { language, t } = usePreferences()
  const [expanded, setExpanded] = useState(false)
  const tagsRef = useRef<HTMLUListElement>(null)
  const [tagsExpanded, setTagsExpanded] = useState(false)
  const [tagsOverflow, setTagsOverflow] = useState(false)

  useEffect(() => {
    setTagsExpanded(false)
  }, [video.video_id])

  useLayoutEffect(() => {
    const list = tagsRef.current
    if (!list || tagsExpanded) {
      return
    }
    const measure = () => setTagsOverflow(list.scrollHeight > list.clientHeight + 1)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [video.video_id, video.tags, tagsExpanded])
  const actions = useVideoActions(video)

  const publishedAt = formatPublishedAt(video.published_at, language)
  const meta = joinDot([formatViewCount(video.view_count, language, t), publishedAt, video.category ? categoryLabel(video.category, t) : null])

  return (
    <div className="watch-info">
      <div className="watch-info__bar">
        <div className="watch-info__channel">
          {video.channel_id && (
            <>
              <ChannelAvatar channelId={video.channel_id} name={video.channel_title ?? ''} size={40} />
              <Link className="watch-info__channel-name" to={channelPagePath(video.channel_id)}>
                {video.channel_title}
              </Link>
            </>
          )}
        </div>

        <div className="watch-info__actions">
          <ReactionPill
            liked={actions.liked}
            disliked={actions.disliked}
            likeCount={video.like_count}
            onLike={actions.toggleLike}
            onDislike={actions.toggleDislike}
          />

          {actions.canSubscribe && (
            <SubscribeButton
              className="watch-info__subscribe"
              subscribed={actions.subscribed}
              onToggle={actions.toggleSubscribe}
            />
          )}
        </div>
      </div>

      <h1 className="watch-info__title">{video.title}</h1>

      <div className="watch-description">
        <p className="watch-description__meta">{meta}</p>

        <p
          className={
            expanded ? 'watch-description__text watch-description__text--expanded' : 'watch-description__text'
          }
        >
          {video.description ?? t('watch.genericDescription')}
        </p>

        <div className="watch-description__footer">
          <button type="button" className="watch-description__toggle" onClick={() => setExpanded((value) => !value)}>
            {expanded ? t('watch.showLess') : t('watch.showMore')}
          </button>
        </div>
      </div>

      {video.tags.length > 0 && (
        <div className="watch-info__tags-block">
          <ul
            ref={tagsRef}
            className={tagsExpanded ? 'watch-info__tags' : 'watch-info__tags watch-info__tags--collapsed'}
          >
            {video.tags.map((tag) => (
              <li key={tag} className="watch-info__tag">
                {tag}
              </li>
            ))}
          </ul>
          {(tagsOverflow || tagsExpanded) && (
            <button
              type="button"
              className="watch-info__tags-toggle"
              aria-expanded={tagsExpanded}
              onClick={() => setTagsExpanded((value) => !value)}
            >
              {tagsExpanded ? t('watch.showLess') : t('watch.showMore')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default WatchInfo
