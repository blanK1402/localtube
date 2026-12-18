import { Film, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import Button from './Button'
import Select from './Select'
import EmptyState from './EmptyState'
import SelectButton from './SelectButton'
import SelectionBar from './SelectionBar'
import SortControl, { type SortDirection } from './SortControl'
import StatusMessage from './StatusMessage'
import VideoGrid from './VideoGrid'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useSelectMode } from '../hooks/useSelectMode'
import { usePersistedState } from '../hooks/usePersistedState'
import { oneOf } from '../utils/oneOf'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import {
  deleteSelectedVideos,
  fetchManagedVideos,
  type ManagedFormat,
  type ManagedSort,
  type ManagedStatus,
  type ManagedWatched,
  type ManagedVideo,
} from '../services/videoManagement'
import { cardVideo } from '../utils/cardVideo'
import { formatBytes } from '../utils/formatBytes'
import { useToast } from '../context/useToast'
import './ManagedVideoList.css'

/** Cards added each time the end of the list comes into view: hundreds of thumbnails at once is slow. */
const PAGE_SIZE = 80

/** The fields the list can be ordered by. Size is not a server column, so it asks the server for the
 *  title order and sorts here (the whole list is loaded). */
const SORT_KEYS = ['title', 'size', 'channel', 'duration', 'published'] as const
type SortKey = (typeof SORT_KEYS)[number]
const SORT_LABELS: Record<SortKey, MessageKey> = {
  title: 'sort.title',
  size: 'sort.size',
  channel: 'sort.channel',
  duration: 'sort.duration',
  published: 'sort.published',
}
const SORT_DIRECTIONS = ['asc', 'desc'] as const
/** The direction a field starts with when it is picked: names A to Z, the rest biggest or newest first. */
function defaultManagedDirection(key: SortKey): SortDirection {
  return key === 'title' || key === 'channel' ? 'asc' : 'desc'
}
const FORMATS = ['all', 'video', 'short'] as const satisfies readonly ManagedFormat[]

interface ManagedVideoListProps {
  /** The state choices, with their counts; the page builds them. */
  statusOptions: { value: ManagedStatus; label: string }[]
  /** State filter, owned by the page. */
  status: ManagedStatus
  onStatusChange: (status: ManagedStatus) => void
  /** Played or not, owned by the page. */
  watched: ManagedWatched
  onWatchedChange: (watched: ManagedWatched) => void
  /** Called after the list deleted videos, so the page can update its counts. */
  onChanged: () => void
}

/** Stored videos as a grid: filters by a select each, order, and the selection to delete them. */
function ManagedVideoList({
  statusOptions,
  status,
  onStatusChange,
  watched,
  onWatchedChange,
  onChanged,
}: ManagedVideoListProps) {
  const { t, language } = usePreferences()
  // Kept on the device, so the list opens with the filter and order last picked.
  const [format, setFormat] = usePersistedState<ManagedFormat>('managementFormat', 'all', oneOf(FORMATS))
  const [sortKey, setSortKey] = usePersistedState<SortKey>('managementSortKey', 'title', oneOf(SORT_KEYS))
  const [sortDirection, setSortDirection] = usePersistedState<SortDirection>('managementSortDirection', 'asc', oneOf(SORT_DIRECTIONS))

  const [items, setItems] = useState<ManagedVideo[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [shown, setShown] = useState(PAGE_SIZE)
  const select = useSelectMode<number>()
  const lastClicked = useRef<number | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const [ownReload, setOwnReload] = useState(0)

  // Load the list whenever a filter or the order changes. The cards on screen stay (faded) while the
  // next ones load, so the grid does not jump.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    const serverSort: ManagedSort = sortKey === 'size' ? 'title' : sortKey
    fetchManagedVideos({ status, format, watched, q: '', sort: serverSort, order: sortDirection })
      .then((response) => {
        if (!cancelled) {
          const sign = sortDirection === 'asc' ? 1 : -1
          setItems(
            sortKey === 'size'
              ? [...response.items].sort((a, b) => sign * ((a.file_size ?? -1) - (b.file_size ?? -1)))
              : response.items,
          )
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true)
        }
      })
      .then(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [status, watched, format, sortKey, sortDirection, ownReload])

  // A selection made under other filters is not carried over, and the grid starts from the top.
  const { replace: clearSelection } = select
  useEffect(() => {
    clearSelection([])
    lastClicked.current = null
    setShown(PAGE_SIZE)
  }, [status, watched, format, sortKey, sortDirection, clearSelection])

  // Deleted and in-progress videos cannot be chosen: no selection for those filters.
  const selectable = status === 'all' || status === 'downloaded' || status === 'stored'
  const visible = items ?? []
  const rendered = visible.slice(0, shown)
  const sentinel = useInfiniteScroll(() => setShown((count) => count + PAGE_SIZE), shown < visible.length)

  const deletableIds = visible.filter((video) => video.deletable).map((video) => video.id)
  const selecting = select.active && selectable
  const selectedCount = select.set.size

  /** Click on a card. Shift extends from the last clicked card to this one. */
  const toggleCard = (index: number, shift: boolean) => {
    const video = visible[index]
    if (!video.deletable) {
      return
    }
    const on = !select.has(video.id)
    const anchor = shift && lastClicked.current !== null ? lastClicked.current : index
    const from = Math.min(anchor, index)
    const to = Math.max(anchor, index)
    const range = visible.slice(from, to + 1).filter((candidate) => candidate.deletable)
    select.setMany(
      range.map((candidate) => candidate.id),
      on,
    )
    lastClicked.current = index
  }

  /** Clicks on the card and on its box land here, so Shift works on both (a change event has no
   *  shiftKey). Space on the box fires a click too. Text being selected is not a click. */
  const onCardClick = (event: MouseEvent, index: number) => {
    if (event.shiftKey) {
      // Shift+click also extends the page's text selection; that highlight is not wanted here.
      window.getSelection()?.removeAllRanges()
    } else if ((event.target as HTMLElement).closest('input') === null && window.getSelection()?.toString()) {
      return
    }
    toggleCard(index, event.shiftKey)
  }

  const handleDelete = async () => {
    setBusy(true)
    try {
      const response = await deleteSelectedVideos([...select.set])
      toast.success(
        t('management.selectedResult', {
          files: response.deleted_files,
          rows: response.deleted_rows,
          skipped: response.skipped,
        }),
      )
      select.stop()
      setOwnReload((key) => key + 1)
      onChanged()
    } catch {
      toast.error(t('management.deleteFailed'))
    } finally {
      setBusy(false)
    }
  }

  const filtered = status !== 'all' || watched !== 'all' || format !== 'all'
  const clearFilters = () => {
    onStatusChange('all')
    onWatchedChange('all')
    setFormat('all')
  }

  const formatOptions = [
    { value: 'all', label: t('management.formatAll') },
    { value: 'video', label: t('management.formatVideo') },
    { value: 'short', label: t('management.formatShort') },
  ] satisfies { value: ManagedFormat; label: string }[]

  const watchedOptions = [
    { value: 'all', label: t('management.watchedAny') },
    { value: 'yes', label: t('management.statWatched') },
    { value: 'no', label: t('management.statUnwatched') },
  ] satisfies { value: ManagedWatched; label: string }[]

  return (
    <section className="managed-list" aria-label={t('management.listTitle')}>
      {/* One row: the filters at the left, the selection and its delete at the right. */}
      <div className="managed-list__bar">
        <div className="managed-list__filters">
          <Select label={t('management.filterState')} value={status} options={statusOptions} onChange={onStatusChange} />
          <Select label={t('management.filterFormat')} value={format} options={formatOptions} onChange={setFormat} />
          <Select label={t('management.statWatched')} value={watched} options={watchedOptions} onChange={onWatchedChange} />
          <SortControl
            value={{ key: sortKey, direction: sortDirection }}
            fields={SORT_KEYS.map((key) => ({ key, label: t(SORT_LABELS[key]) }))}
            label={t('management.sortLabel')}
            directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
            onChange={(next) => {
              setSortKey(next.key)
              setSortDirection(next.key === sortKey ? next.direction : defaultManagedDirection(next.key))
            }}
          />
          {filtered && (
            <button type="button" className="managed-list__reset" onClick={clearFilters}>
              <X size={14} aria-hidden="true" />
              {t('management.clearFilters')}
            </button>
          )}
        </div>
        {selectable && !select.active && (
          <div className="managed-list__selection">
            <SelectButton onClick={select.start} />
          </div>
        )}
      </div>

      {loadError && <StatusMessage error role="alert">{t('management.loadFailed')}</StatusMessage>}

      <div className={loading && items !== null ? 'managed-list__panel managed-list__panel--loading' : 'managed-list__panel'}>
        {items === null && !loadError && <StatusMessage role="status">{t('management.loading')}</StatusMessage>}

        {items !== null && items.length === 0 && (
          <EmptyState
            icon={Film}
            title={t('management.empty')}
            action={filtered ? { label: t('management.clearFilters'), onClick: clearFilters } : undefined}
          />
        )}

        {rendered.length > 0 && (
          <VideoGrid
            // No headings: the Shorts block is told apart by its own rows, not by a title.
            titles={null}
            entries={rendered.map((video) => ({
              key: video.id,
              video: cardVideo({
                id: video.id,
                video_id: video.video_id,
                title: video.title,
                format: video.format === 'short' ? 'short' : 'video',
                duration: video.duration,
                channel_id: video.channel_id,
                channel_title: video.channel_title,
                published_at: video.published_at,
                view_count: video.view_count,
                download_status: video.download_status,
              }),
              selection: selecting
                ? {
                    checked: select.has(video.id),
                    disabled: !video.deletable,
                    label: video.deletable
                      ? t('management.selectVideo', { title: video.title })
                      : t('management.notSelectable', { title: video.title }),
                  }
                : undefined,
              badge: video.file_size ? (
                <span className="video-grid__badge">{formatBytes(video.file_size, language)}</span>
              ) : null,
            }))}
            // Every video here is stored: the storage badge would only crowd the corner with the size.
            showStorage={false}
            onEntryClick={selecting ? (index, event) => onCardClick(event, index) : undefined}
          />
        )}
        <div ref={sentinel} />
      </div>

      {selecting && (
        <SelectionBar select={select} ids={deletableIds} count={selectedCount}>
          <Button variant="danger" disabled={busy || selectedCount === 0} onClick={handleDelete}>
            <Trash2 size={16} aria-hidden="true" />
            {t('management.deleteIdle')}
          </Button>
        </SelectionBar>
      )}
    </section>
  )
}

export default ManagedVideoList
