import type { CSSProperties } from 'react'
import { Check, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'

import { useApiResource } from '../hooks/useApiResource'
import { usePersistedState } from '../hooks/usePersistedState'
import { oneOf } from '../utils/oneOf'
import { useChannelList } from '../hooks/useChannelList'
import { usePreferences } from '../preferences/usePreferences'
import {
  startLatestDownloads,
  type LatestDownloadResult,
  type LatestKind,
} from '../services/downloads'
import type { ChannelListItem } from '../types/channel'
import type { DownloadList } from '../types/downloadList'
import { avatarUrl } from '../utils/cacheUrl'
import { chunk } from '../utils/chunk'
import { normalize } from '../utils/normalize'
import { VIDEO_FORMAT } from '../types/video'
import Button from './Button'
import Modal from './Modal'
import { NoResults } from './EmptyState'
import Select, { type SelectOption } from './Select'
import SortControl from './SortControl'
import TextInput from './TextInput'
import StatusMessage from './StatusMessage'
import SearchField from './SearchField'
import UserAvatar from './UserAvatar'
import { useToast } from '../context/useToast'
import './SubscriptionDownloads.css'

/** Channels per request: the API rejects more than 50 channels in one request. */
const BATCH = 50

/** Videos per channel the API accepts. */
const MIN_LIMIT = 1
const MAX_LIMIT = 50

/** Video heights offered, highest first; the server downloads up to 1080. */
const VIDEO_HEIGHTS = [1080, 720, 480, 360, 240, 144]

/** Audio bitrates offered in kbps; null is the best audio the video has. */
const AUDIO_KBPS: (number | null)[] = [null, 128, 64]

/** What one choice of the quality select asks the server for. */
interface FormatChoice {
  quality: number
  audio_only: boolean
  audio_kbps: number | null
}

/** Tab value of the stored channels; any other value is the id of a download list. */
const SOURCE_SUBS = 'subs'

/** Uploads can be limited to the last 1, 3, 5 or 7 days. */
const AGE_DAYS = [1, 3, 5, 7]

/** The channel list is ordered by rate: highest first (descending) or lowest first (ascending). */
type RateOrder = 'high' | 'low'
const RATE_ORDERS = ['high', 'low'] as const satisfies readonly RateOrder[]
const LATEST_KINDS = ['all', 'video', 'short'] as const satisfies readonly LatestKind[]

/** A tab of the channel sources: the stored channels, or one download list. */
interface SourceTab {
  value: string
  label: string
  /** The channels the tab holds; null means the subscriptions (the stored channels the account follows). */
  channelIds: Set<number> | null
}

/** The channels a source holds. */
function membersOf(tab: SourceTab, channels: ChannelListItem[]): ChannelListItem[] {
  return channels.filter((channel) => (tab.channelIds === null ? channel.subscribed : tab.channelIds.has(channel.id)))
}

/** Channels by rate, channels without a rate last. */
function byRate(order: RateOrder) {
  return (a: ChannelListItem, b: ChannelListItem): number => {
    if (a.rate === b.rate) {
      return 0
    }
    if (a.rate === null) {
      return 1
    }
    if (b.rate === null) {
      return -1
    }
    return order === 'high' ? b.rate - a.rate : a.rate - b.rate
  }
}

interface SubscriptionDownloadsProps {
  /** Called once the videos are queued, so the list of downloads shows them. */
  onQueued: () => void
}

/**
 * Queues the latest uploads of channels. All the channels are listed; the source checkboxes pick
 * the channels of a source, and only the picked ones are queued. Select all picks the listed channels.
 */
function SubscriptionDownloads({ onQueued }: SubscriptionDownloadsProps) {
  const { t } = usePreferences()
  const { channels, loading, error } = useChannelList()
  const lists = useApiResource<DownloadList[]>('/download-lists')
  /** The source checkboxes that are checked. Each one is its own; the subscriptions start checked. */
  const [checkedSources, setCheckedSources] = useState<Set<string>>(() => new Set([SOURCE_SUBS]))
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(5)
  const [kind, setKind] = usePersistedState<LatestKind>('latestKind', 'all', oneOf(LATEST_KINDS))
  const [format, setFormat] = useState('video-360')
  const [maxAgeDays, setMaxAgeDays] = useState(0)
  const [query, setQuery] = useState('')
  const [rateOrder, setRateOrder] = usePersistedState<RateOrder>('latestRateOrder', 'high', oneOf(RATE_ORDERS))
  /** Channels picked. Null until the user changes the picks: then the subscriptions are picked. */
  const [picked, setPicked] = useState<Set<number> | null>(null)
  const [busy, setBusy] = useState(false)
  /** Phones fold the settings away under one line; the PC always shows them. */
  const [settingsOpen, setSettingsOpen] = useState(false)
  const toast = useToast()

  /** One tab for the stored channels, then one per download list. */
  const sourceTabs: SourceTab[] = [
    { value: SOURCE_SUBS, label: t('downloads.latestSourceSubs'), channelIds: null },
    ...(lists.data ?? []).map((item) => ({
      value: String(item.id),
      label: item.name,
      channelIds: new Set(item.channel_ids),
    })),
  ]
  const pickedIds = picked ?? new Set(channels.filter((channel) => channel.subscribed).map((channel) => channel.id))
  const included = channels.filter((channel) => pickedIds.has(channel.id))

  /** All channels: matching the name, in the chosen order. */
  const needle = normalize(query.trim())
  const matching = channels.filter((channel) => normalize(channel.name).includes(needle))
  const visible = matching.sort(byRate(rateOrder))

  /**
   * Checking a source picks its channels. Unchecking it unpicks them, except the ones another
   * checked source still holds, so each source's checkbox is independent of the others.
   */
  const toggleSource = (tab: SourceTab) => {
    const on = !checkedSources.has(tab.value)
    const nextChecked = new Set(checkedSources)
    if (on) {
      nextChecked.add(tab.value)
    } else {
      nextChecked.delete(tab.value)
    }
    /** Channels held by a source that stays checked. */
    const kept = new Set<number>()
    for (const other of sourceTabs) {
      if (nextChecked.has(other.value)) {
        for (const channel of membersOf(other, channels)) {
          kept.add(channel.id)
        }
      }
    }
    const next = new Set(pickedIds)
    for (const channel of membersOf(tab, channels)) {
      if (on) {
        next.add(channel.id)
      } else if (!kept.has(channel.id)) {
        next.delete(channel.id)
      }
    }
    setPicked(next)
    setCheckedSources(nextChecked)
  }

  /** The quality select's options: video heights, then audio bitrates. */
  const formatOptions: (SelectOption<string> & { choice: FormatChoice })[] = [
    ...VIDEO_HEIGHTS.map((height) => ({
      value: `video-${height}`,
      label: `${height}p`,
      choice: { quality: height, audio_only: false, audio_kbps: null },
    })),
    ...AUDIO_KBPS.map((kbps) => ({
      value: `audio-${kbps ?? 'best'}`,
      label: kbps === null ? t('downloads.audioOnly') : t('downloads.latestAudioKbps', { kbps }),
      choice: { quality: 360, audio_only: true, audio_kbps: kbps },
    })),
  ]
  /** Age limit options: no limit, or the last 1, 3, 5 or 7 days. */
  const ageOptions: SelectOption<number>[] = [
    { value: 0, label: t('downloads.latestAnyDate') },
    ...AGE_DAYS.map((days) => ({
      value: days,
      label: days === 1 ? t('downloads.latestDay') : t('downloads.latestDays', { count: days }),
    })),
  ]
  const kindOptions: SelectOption<LatestKind>[] = [
    { value: 'all', label: t('downloads.kindAll') },
    { value: VIDEO_FORMAT.VIDEO, label: t('downloads.kindVideos') },
    { value: VIDEO_FORMAT.SHORT, label: t('downloads.kindShorts') },
  ]
  const chosen = formatOptions.find((option) => option.value === format)?.choice ?? formatOptions[0].choice

  /** What the videos-per-channel field shows: free while typing, brought back into range when it loses the focus. */
  const [limitText, setLimitText] = useState(String(limit))
  const typeLimit = (text: string) => {
    setLimitText(text)
    const value = Number(text)
    if (Number.isInteger(value) && value >= MIN_LIMIT && value <= MAX_LIMIT) {
      setLimit(value)
    }
  }
  const settleLimit = () => setLimitText(String(limit))
  const upTo = included.length * limit

  const toggleChannel = (id: number) => {
    const next = new Set(pickedIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    setPicked(next)
  }
  /** Picks, or unpicks, the channels the filter shows. */
  const setVisible = (on: boolean) => {
    const next = new Set(pickedIds)
    for (const channel of visible) {
      if (on) {
        next.add(channel.id)
      } else {
        next.delete(channel.id)
      }
    }
    setPicked(next)
  }
  const kindLabel = kindOptions.find((option) => option.value === kind)?.label ?? ''
  const formatLabel = formatOptions.find((option) => option.value === format)?.label ?? ''

  const run = async () => {
    const ids = included.map((channel) => channel.id)
    if (ids.length === 0) {
      return
    }
    // The dialog is not needed while the videos are queued: it closes now and the result comes as a toast.
    setOpen(false)
    setBusy(true)
    try {
      const merged: LatestDownloadResult = { queued: 0, channels: [] }
      for (const batch of chunk(ids, BATCH)) {
        const result = await startLatestDownloads({
          channels: batch,
          limit,
          kind,
          ...chosen,
          max_age_days: maxAgeDays === 0 ? null : maxAgeDays,
        })
        merged.queued += result.queued
        merged.channels.push(...result.channels)
      }
      const failedChannels = merged.channels.filter((channel) => channel.error).length
      const queuedChannels = merged.channels.filter((channel) => channel.queued > 0).length
      const queued = t('downloads.latestQueued', { count: merged.queued, channels: queuedChannels })
      if (failedChannels > 0) toast.error(`${queued} ${t('downloads.latestFailed', { count: failedChannels })}`)
      else toast.success(queued)
      onQueued()
    } catch {
      toast.error(t('downloads.latestRunError'))
    } finally {
      setBusy(false)
    }
  }


  return (
    <section className="sub-dl" aria-label={t('downloads.latestTitle')}>
      <div className="sub-dl__bar">
        <Button disabled={loading || channels.length === 0} loading={busy} onClick={() => setOpen(true)}>
          {t('downloads.latestOpen')}
        </Button>
      </div>

      {error && <StatusMessage error>{t('downloads.latestLoadError')}</StatusMessage>}

      <Modal open={open} onClose={() => setOpen(false)} labelledBy="sub-dl-title" className="sub-dl__dialog">
        <div className="sub-dl__sheet">
          <header className="sub-dl__top">
            <h2 id="sub-dl-title" className="sub-dl__title">
              {t('downloads.latestTitle')}
            </h2>
            <button type="button" className="sub-dl__close" aria-label={t('downloads.latestClose')} onClick={() => setOpen(false)}>
              <X size={20} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </header>

          <div className="sub-dl__layout">
            <aside className={settingsOpen ? 'sub-dl__recipe sub-dl__recipe--open' : 'sub-dl__recipe'}>
              <div className="sub-dl__hero" aria-live="polite">
                <span className="sub-dl__total">{upTo}</span>
                <span className="sub-dl__total-label">
                  {t('downloads.latestUpTo', { count: upTo })}
                  <small>{t('downloads.latestFrom', { count: included.length })}</small>
                </span>
              </div>

              <button
                type="button"
                className="sub-dl__settings-toggle"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen(!settingsOpen)}
              >
                <SlidersHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
                <span>{t('downloads.latestSettings')}</span>
                <span className="sub-dl__settings-sum">{`${limit} · ${kindLabel} · ${formatLabel}`}</span>
              </button>

              <div className="sub-dl__fields">
                <div className="sub-dl__field">
                  <span className="sub-dl__label">{t('downloads.latestLimit')}</span>
                  <TextInput
                    type="number"
                    inputMode="numeric"
                    min={MIN_LIMIT}
                    max={MAX_LIMIT}
                    value={limitText}
                    aria-label={t('downloads.latestLimit')}
                    onChange={(event) => typeLimit(event.target.value)}
                    onBlur={settleLimit}
                  />
                </div>
                <div className="sub-dl__field">
                  <span className="sub-dl__label">{t('downloads.latestKind')}</span>
                  <Select value={kind} options={kindOptions} onChange={setKind} label={t('downloads.latestKind')} />
                </div>
                <div className="sub-dl__field">
                  <span className="sub-dl__label">{t('downloads.quality')}</span>
                  <Select value={format} options={formatOptions} onChange={setFormat} label={t('downloads.quality')} />
                </div>
                <div className="sub-dl__field">
                  <span className="sub-dl__label">{t('downloads.latestMaxAge')}</span>
                  <Select value={maxAgeDays} options={ageOptions} onChange={setMaxAgeDays} label={t('downloads.latestMaxAge')} />
                </div>
              </div>

              <p className="sub-dl__hint">{t('downloads.latestHint')}</p>
            </aside>

            <div className="sub-dl__wall">
              {!loading && !error && channels.length === 0 && <p className="sub-dl__hint">{t('downloads.latestEmpty')}</p>}

              {channels.length > 0 && (
                <>
                  <div className="sub-dl__chips" role="group" aria-label={t('downloads.latestSource')}>
                    {sourceTabs.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        className="sub-dl__chip"
                        aria-pressed={checkedSources.has(tab.value)}
                        onClick={() => toggleSource(tab)}
                      >
                        {tab.label}
                        <span className="sub-dl__chip-count">{membersOf(tab, channels).length}</span>
                      </button>
                    ))}
                  </div>

                  <div className="sub-dl__toolbar">
                    <SearchField
                      className="sub-dl__search"
                      value={query}
                      placeholder={t('channels.filterPlaceholder')}
                      onChange={setQuery}
                    />
                    <SortControl
                      value={{ key: 'rate', direction: rateOrder === 'high' ? 'desc' : 'asc' }}
                      fields={[{ key: 'rate', label: t('downloads.latestSort') }]}
                      label={t('downloads.latestSort')}
                      directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
                      onChange={(next) => setRateOrder(next.direction === 'desc' ? 'high' : 'low')}
                    />
                    <div className="sub-dl__quick">
                      <button type="button" onClick={() => setVisible(true)}>{t('downloads.latestAll')}</button>
                      <button type="button" onClick={() => setVisible(false)}>{t('downloads.latestNone')}</button>
                    </div>
                  </div>

                  {visible.length === 0 ? (
                    <NoResults compact query={query} onClear={() => setQuery('')} />
                  ) : (
                    <ul className="sub-dl__grid">
                      {visible.map((channel) => {
                        const on = pickedIds.has(channel.id)
                        return (
                          <li key={channel.id}>
                            <button
                              type="button"
                              className="sub-dl__tile"
                              aria-pressed={on}
                              aria-label={t('downloads.latestInclude', { name: channel.name })}
                              onClick={() => toggleChannel(channel.id)}
                            >
                              <span className="sub-dl__tile-pic">
                                <UserAvatar name={channel.name} avatar={avatarUrl(channel.channel_id)} size={56} />
                                <span className="sub-dl__tile-check" aria-hidden="true">
                                  <Check size={14} strokeWidth={3} />
                                </span>
                              </span>
                              <span className="sub-dl__tile-name">{channel.name}</span>
                              {channel.rate !== null && (
                                <span className="sub-dl__tile-rate" style={{ '--rate': channel.rate } as CSSProperties} aria-hidden="true" />
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>

          <footer className="sub-dl__launch">
            <Button
              variant="primary"
              size="lg"
              className="sub-dl__go"
              disabled={busy || loading || included.length === 0}
              onClick={run}
            >
              {t('downloads.latestStart', { count: included.length })}
            </Button>
          </footer>
        </div>
      </Modal>
    </section>
  )
}

export default SubscriptionDownloads
