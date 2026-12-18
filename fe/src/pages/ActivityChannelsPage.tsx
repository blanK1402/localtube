import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Bell } from 'lucide-react'
import { Link } from 'react-router'

import ChannelAvatar from '../components/ChannelAvatar'
import { NoResults } from '../components/EmptyState'
import SortControl, { type SortDirection, type SortField } from '../components/SortControl'
import { useActiveUser } from '../context/useUser'
import { useChannelList } from '../hooks/useChannelList'
import { usePersistedState } from '../hooks/usePersistedState'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { apiSend } from '../services/api'
import type { ChannelListItem } from '../types/channel'
import { oneOf } from '../utils/oneOf'
import { channelPagePath } from '../utils/channelUrl'
import { CHANNEL_SORT_KEYS, CHANNEL_SORT_LABELS, defaultChannelDirection, sortChannels, type ChannelSortKey } from '../utils/channelSort'
import ActivityListShell from './ActivityListShell'
import SearchField from '../components/SearchField'
import { useToast } from '../context/useToast'

const SORT_DIRECTIONS = ['asc', 'desc'] as const

interface ActivityChannelsPageProps {
  /** Icon shown next to the title. */
  icon: LucideIcon
  /** Translation keys are literal, so `t` can check them. */
  emptyMessage: MessageKey
  errorMessage: MessageKey
}

/**
 * The channels the active account follows, on `/activity/subscriptions`: a grid of channel tiles,
 * with a search and an order, as YouTube's subscriptions page has them.
 * The button of each tile follows or unfollows the channel. A channel unfollowed here stays in the
 * grid until the page is left, with its button saying "Subscribe", so it can be followed again.
 */
function ActivityChannelsPage({ icon, emptyMessage, errorMessage }: ActivityChannelsPageProps) {
  const { t } = usePreferences()
  const userId = useActiveUser().id
  const { channels: stored, loading, error } = useChannelList()

  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = usePersistedState<ChannelSortKey>('activitySubsSort', 'name', oneOf(CHANNEL_SORT_KEYS))
  const [sortDirection, setSortDirection] = usePersistedState<SortDirection>('activitySubsDirection', 'asc', oneOf(SORT_DIRECTIONS))
  const sortFields: SortField<ChannelSortKey>[] = CHANNEL_SORT_KEYS.map((key) => ({ key, label: t(CHANNEL_SORT_LABELS[key]) }))
  /** The state of the channels the user has pressed the button of, by the id of the channel. */
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const toast = useToast()

  const isSubscribed = (channel: ChannelListItem) => (channel.id in toggled ? toggled[channel.id] : channel.subscribed)
  // Followed channels, plus the ones unfollowed on this page (they stay until it is left).
  const followed = stored.filter((channel) => channel.id in toggled || channel.subscribed)

  const needle = query.trim().toLocaleLowerCase()
  const visible = sortChannels(
    followed.filter((channel) => channel.name.toLocaleLowerCase().includes(needle)),
    sortKey,
    sortDirection,
  )

  const toggle = (channel: ChannelListItem) => {
    if (busyId !== null) {
      return
    }
    const next = !isSubscribed(channel)
    setBusyId(channel.id)
    apiSend(`/users/${userId}/follows/${channel.id}`, { method: next ? 'POST' : 'DELETE' })
      .then(() => setToggled((previous) => ({ ...previous, [channel.id]: next })))
      .catch(() => toast.error(t('activity.subscribeFailed')))
      .finally(() => setBusyId(null))
  }

  return (
    <ActivityListShell
      icon={icon}
      count={followed.length}
      loading={loading}
      error={error}
      emptyMessage={emptyMessage}
      errorMessage={errorMessage}
    >
      <div className="activity__toolbar">
        <SearchField
          className="activity__search"
          value={query}
          placeholder={t('channels.filterPlaceholder')}
          onChange={setQuery}
        />
        <SortControl
          value={{ key: sortKey, direction: sortDirection }}
          fields={sortFields}
          label={t('channels.sortLabel')}
          directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
          onChange={(next) => {
            setSortKey(next.key)
            setSortDirection(next.key === sortKey ? next.direction : defaultChannelDirection(next.key))
          }}
        />
      </div>

      {visible.length === 0 && followed.length > 0 && <NoResults query={query} onClear={() => setQuery('')} />}

      <ul className="activity__subs">
        {visible.map((channel) => {
          const subscribed = isSubscribed(channel)
          return (
            <li key={channel.id} className="activity__sub">
              <ChannelAvatar channelId={channel.channel_id} name={channel.name} size={96} />
              <Link className="activity__sub-name" to={channelPagePath(channel.channel_id)} title={channel.name}>
                {channel.name}
              </Link>
              <button
                type="button"
                className={subscribed ? 'activity__sub-button activity__sub-button--on' : 'activity__sub-button'}
                disabled={busyId === channel.id}
                onClick={() => toggle(channel)}
              >
                {subscribed && <Bell size={14} strokeWidth={2} aria-hidden="true" />}
                {subscribed ? t('watch.subscribed') : t('watch.subscribe')}
              </button>
            </li>
          )
        })}
      </ul>
    </ActivityListShell>
  )
}

export default ActivityChannelsPage
