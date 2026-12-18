import { useState } from 'react'
import { Gauge, Plus, RotateCcw, Trash2, Users } from 'lucide-react'

import AddChannelsDialog from '../components/AddChannelsDialog'
import Button from '../components/Button'
import ChannelCard from '../components/ChannelCard'
import SortControl, { type SortDirection, type SortField } from '../components/SortControl'
import DownloadListsPanel from '../components/DownloadListsPanel'
import ConfirmDialog from '../components/ConfirmDialog'
import PageHeader from '../components/PageHeader'
import EmptyState, { NoResults } from '../components/EmptyState'
import SelectButton from '../components/SelectButton'
import SelectionBar from '../components/SelectionBar'
import SyncAllDialog from '../components/SyncAllDialog'
import StatusMessage from '../components/StatusMessage'
import TabBar from '../components/TabBar'
import SearchField from '../components/SearchField'
import { useToast } from '../context/useToast'
import { useActiveUser } from '../context/useUser'
import { useChannelList } from '../hooks/useChannelList'
import { usePersistedState } from '../hooks/usePersistedState'
import { useSelectMode } from '../hooks/useSelectMode'
import { usePreferences } from '../preferences/usePreferences'
import { apiFetch } from '../services/api'
import { chunk } from '../utils/chunk'
import { CHANNEL_SORT_KEYS, CHANNEL_SORT_LABELS, defaultChannelDirection, sortChannels, type ChannelSortKey } from '../utils/channelSort'
import { oneOf } from '../utils/oneOf'
import { normalize } from '../utils/normalize'
import '../components/DownloadsModule.css'
import './ChannelsPage.css'

const SORT_DIRECTIONS = ['asc', 'desc'] as const

/** What resetting the rates did, as the API returns it. */
interface RateResetResult {
  channels: number
  rate: number | null
}

/** What a sync did for one channel, as the API returns it. */
interface ChannelSyncResult {
  reference: string
  channel_id: string | null
  name: string | null
  stored: number
  error: string | null
}

/** Channels per sync request: the API rejects more than this in one request. */
const SYNC_BATCH = 50
/** Latest uploads per channel the sync button may store: the API's limit. */
const SYNC_LIMIT_MAX = 50

/** Tabs of the page: the channels to manage, and the classification of what each publishes. */
type ChannelsTab = 'channels' | 'lists'

/** Manages the channels stored in the database. */
function ChannelsPage() {
  const { t } = usePreferences()
  const userId = useActiveUser().id
  const [tab, setTab] = useState<ChannelsTab>('channels')
  const { channels, loading, error: loadFailed, reload: load } = useChannelList()
  const [actionFailed, setActionFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const selection = useSelectMode<number>()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [filter, setFilter] = useState('')
  const [sortKey, setSortKey] = usePersistedState<ChannelSortKey>('channelsSort', 'name', oneOf(CHANNEL_SORT_KEYS))
  const [sortDirection, setSortDirection] = usePersistedState<SortDirection>('channelsDirection', 'asc', oneOf(SORT_DIRECTIONS))
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [addLimit, setAddLimit] = useState(5)
  /** A sync runs: the sync button shows it. */
  const [syncing, setSyncing] = useState(false)
  const [rating, setRating] = useState(false)
  const [syncLimit, setSyncLimit] = useState(10)
  const [syncOpen, setSyncOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const toast = useToast()
  const done = (text: string) => toast.success(text)
  const failed = () => {
    setActionFailed(true)
    toast.error(t('channels.actionError'))
  }

  const sync = async (ids: string[], videosPerChannel: number, onDone?: () => void): Promise<boolean> => {
    if (ids.length === 0) {
      return false
    }
    setBusy(true)
    setSyncing(true)
    setActionFailed(false)
    try {
      for (const batch of chunk(ids, SYNC_BATCH)) {
        await apiFetch<ChannelSyncResult[]>('/sync', {
          method: 'POST',
          body: JSON.stringify({ channels: batch, limit: videosPerChannel }),
        })
      }
      onDone?.()
      done(t(adding ? 'channels.addDone' : 'channels.syncDone', { count: ids.length }))
      return true
    } catch {
      // Adding keeps its dialog open, which says it inside; the other syncs answer with a toast.
      if (adding) setActionFailed(true)
      else failed()
      return false
    } finally {
      setSyncing(false)
      setBusy(false)
      load()
    }
  }

  /** The ids or URLs the form names, split by commas or spaces: one per channel. */
  const draftIds = draft.split(/[\s,]+/).filter(Boolean)

  const openAdd = () => {
    setActionFailed(false)
    setAdding(true)
  }

  const addDraft = () => {
    // The dialog stays open (button spinning) until the server has added the channels; it closes only on success.
    void sync(draftIds, addLimit, () => setDraft('')).then((added) => {
      if (added) {
        setAdding(false)
      }
    })
  }

  const query = normalize(filter.trim())
  const visible = sortChannels(
    channels.filter((channel) => normalize(channel.name).includes(query)),
    sortKey,
    sortDirection,
  )
  const hasChannels = channels.length > 0
  const chosen = channels.filter((channel) => selection.has(channel.id))

  const rateSelected = () => {
    setRating(true)
    setBusy(true)
    setActionFailed(false)
    apiFetch(`/channels/rates?user_id=${userId}`, {
      method: 'POST',
      body: JSON.stringify({ channel_ids: chosen.map((channel) => channel.id) }),
    })
      .then(() => done(t('channels.rateDone', { count: chosen.length })))
      .catch(failed)
      .finally(() => {
        setRating(false)
        setBusy(false)
        load()
      })
  }

  /** Stores the latest uploads of the chosen channels, as many per channel as the dialog says. */
  const syncChosen = (limit: number) => {
    setSyncOpen(false)
    setSyncLimit(limit)
    void sync(
      chosen.map((channel) => channel.channel_id),
      limit,
    )
  }

  /** Gives every channel with data the average of their rates: the server does the sum. */
  const resetRates = () => {
    setResetOpen(false)
    setBusy(true)
    setActionFailed(false)
    apiFetch<RateResetResult>(`/channels/rates/average?user_id=${userId}`, { method: 'POST' })
      .then((result) =>
        done(
          result.rate === null
            ? t('channels.resetRateEmpty')
            : t('channels.resetRateDone', { count: result.channels, value: `${Math.round(result.rate * 100)}%` }),
        ),
      )
      .catch(failed)
      .finally(() => {
        setBusy(false)
        load()
      })
  }

  const removeSelected = () => {
    setConfirmingDelete(false)
    setActionFailed(false)
    const count = chosen.length
    Promise.all(chosen.map((channel) => apiFetch(`/channels/${channel.id}`, { method: 'DELETE' })))
      .then(() => {
        selection.replace([])
        done(t('channels.deleteDone', { count }))
      })
      .catch(failed)
      .finally(load)
  }

  return (
    <section className="channels">
      <PageHeader
        title={t('channels.title')}
        icon={Users}
        subtitle={t('channels.subtitle')}
        action={
          <div className="channels__header-actions">
            {hasChannels && tab === 'channels' && !selection.active && <SelectButton onClick={selection.start} />}
            {hasChannels && tab === 'channels' && (
              <Button disabled={busy} onClick={() => setResetOpen(true)}>
                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                {t('channels.resetRate')}
              </Button>
            )}
            <Button variant="primary" data-testid="channels-add" disabled={busy} onClick={openAdd}>
              <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
              {t('channels.addButton')}
            </Button>
          </div>
        }
      />

      {loadFailed && <StatusMessage error>{t('channels.loadError')}</StatusMessage>}

      {/* The tabs keep their place: nothing above them changes height when the page switches tab. */}
      {hasChannels && (
        <TabBar
          idPrefix="channels"
          tabs={[
            { id: 'channels', label: t('channels.tabChannels'), count: channels.length },
            { id: 'lists', label: t('channels.tabLists') },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}

      {hasChannels && tab === 'lists' && <DownloadListsPanel channels={channels} />}

      {hasChannels && tab === 'channels' && (
        <>
          <div className="channels__toolbar">
            <SearchField
              className="channels__search"
              value={filter}
              placeholder={t('channels.filterPlaceholder')}
              onChange={setFilter}
            />
            <SortControl
              value={{ key: sortKey, direction: sortDirection }}
              fields={CHANNEL_SORT_KEYS.map((key): SortField<ChannelSortKey> => ({ key, label: t(CHANNEL_SORT_LABELS[key]) }))}
              label={t('channels.sortLabel')}
              directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
              onChange={(next) => {
                setSortKey(next.key)
                setSortDirection(next.key === sortKey ? next.direction : defaultChannelDirection(next.key))
              }}
            />
          </div>

          {visible.length === 0 ? (
            <NoResults query={filter} onClear={() => setFilter('')} />
          ) : (
            <ul
              className={selection.active ? 'channels__grid channels__grid--selecting' : 'channels__grid'}
              aria-label={t('channels.title')}
            >
              {visible.map((channel) => (
                <ChannelCard
                  key={channel.id}
                  channel={channel}
                  selecting={selection.active}
                  selected={selection.has(channel.id)}
                  onToggleSelected={() => selection.toggle(channel.id)}
                />
              ))}
            </ul>
          )}

          {selection.active && (
            <SelectionBar select={selection} ids={visible.map((channel) => channel.id)} count={chosen.length}>
              <Button variant="primary" disabled={busy || chosen.length === 0} loading={syncing} onClick={() => setSyncOpen(true)}>
                {t('channels.sync')}
              </Button>
              <Button disabled={busy || chosen.length === 0} loading={rating} onClick={rateSelected}>
                <Gauge size={16} strokeWidth={2} aria-hidden="true" />
                {t('channels.rateSelected')}
              </Button>
              <Button variant="danger" disabled={busy || chosen.length === 0} onClick={() => setConfirmingDelete(true)}>
                <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                {t('common.delete')}
              </Button>
            </SelectionBar>
          )}

        </>
      )}

      {!loading && !hasChannels && !loadFailed && (
        <EmptyState icon={Users} title={t('channels.empty')} action={{ label: t('channels.addButton'), onClick: openAdd }} />
      )}

      <AddChannelsDialog
        open={adding}
        draft={draft}
        onDraftChange={setDraft}
        count={draftIds.length}
        limit={addLimit}
        onLimitChange={setAddLimit}
        busy={busy}
        failed={actionFailed}
        onConfirm={addDraft}
        onClose={() => setAdding(false)}
      />

      <ConfirmDialog
        open={resetOpen}
        title={t('channels.resetRateTitle')}
        message={t('channels.resetRateConfirm')}
        confirmLabel={t('channels.resetRate')}
        onConfirm={resetRates}
        onCancel={() => setResetOpen(false)}
      />

      <SyncAllDialog
        open={syncOpen}
        title={t('channels.sync')}
        limit={syncLimit}
        max={SYNC_LIMIT_MAX}
        busy={busy}
        onConfirm={syncChosen}
        onClose={() => setSyncOpen(false)}
      />

      <ConfirmDialog
        open={confirmingDelete}
        title={t('channels.deleteTitle')}
        message={t('channels.deleteSelectedConfirm', { count: chosen.length })}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={removeSelected}
        onCancel={() => setConfirmingDelete(false)}
      />
    </section>
  )
}

export default ChannelsPage
