import { useState } from 'react'
import { CircleCheck, Download, HardDrive, Pause, Play, RotateCcw, Trash2, type LucideIcon } from 'lucide-react'

import Button from './Button'
import ConfirmDialog from './ConfirmDialog'
import EmptyState from './EmptyState'
import DownloadForm from './DownloadForm'
import DownloadRow from './DownloadRow'
import StatusMessage from './StatusMessage'
import SelectButton from './SelectButton'
import SelectionBar from './SelectionBar'
import SubscriptionDownloads from './SubscriptionDownloads'
import TabBar from './TabBar'
import { useDownloads, type BulkKind } from '../hooks/useDownloads'
import { useSelectMode } from '../hooks/useSelectMode'
import { useRunAction } from '../hooks/useRunAction'
import { usePreferences } from '../preferences/usePreferences'
import type { MessageKey } from '../i18n'
import { useToast } from '../context/useToast'
import type { Video } from '../types/video'
import './DownloadsModule.css'

type Tab = 'running' | 'downloaded' | 'failed'

const TABS: { id: Tab; label: MessageKey }[] = [
  { id: 'running', label: 'downloads.tabRunning' },
  { id: 'downloaded', label: 'downloads.tabDownloaded' },
  { id: 'failed', label: 'downloads.tabFailed' },
]

const EMPTY_ICONS: Record<Tab, LucideIcon> = {
  running: Download,
  downloaded: HardDrive,
  failed: CircleCheck,
}

const EMPTY_KEYS: Record<Tab, MessageKey> = {
  running: 'downloads.emptyRunning',
  downloaded: 'downloads.emptyDownloaded',
  failed: 'downloads.emptyFailed',
}

/** Success text of each action on several downloads; each takes `{count}`. */
const BULK_DONE: Record<BulkKind, MessageKey> = {
  pause: 'downloads.pausedDone',
  resume: 'downloads.resumedDone',
  retry: 'downloads.retriedDone',
  delete: 'downloads.deletedDone',
}

/** Downloads page content: start a download from a URL, then see the downloads waiting, running, paused, failed and finished, each with its thumbnail and its actions. */
function DownloadsModule() {
  const { t } = usePreferences()
  const {
    videos,
    progress,
    loading,
    failed,
    add,
    remove,
    pause,
    resume,
    retry,
    retryAll,
    cancel,
    discardFailed,
    refresh,
    many,
    pending,
    bulk,
  } = useDownloads()
  // The bulk action running: its button spins and the others wait.
  const [bulkKind, setBulkKind] = useState<BulkKind | null>(null)
  const [tab, setTab] = useState<Tab>('running')
  const toast = useToast()
  const [pendingRemove, setPendingRemove] = useState<Video | null>(null)
  const [confirmCancelSelected, setConfirmCancelSelected] = useState(false)
  const select = useSelectMode<number>()
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false)

  const running = videos.filter((video) =>
    video.download_status === 'queued' ||
    video.download_status === 'downloading' ||
    video.download_status === 'paused',
  )
  const downloadedVideos = videos.filter((video) => video.download_status === 'ready')
  const failedVideos = videos.filter((video) => video.download_status === 'failed')
  const shown = tab === 'running' ? running : tab === 'downloaded' ? downloadedVideos : failedVideos
  const counts: Record<Tab, number> = {
    running: running.length,
    downloaded: downloadedVideos.length,
    failed: failedVideos.length,
  }

  // Only the downloads still shown in this tab count as chosen; a choice outlives a refresh.
  const selectedVideos = shown.filter((video) => select.has(video.id))
  // A row whose change the server has not shown yet takes no other action until it does.
  const chosenVideos = selectedVideos.filter((video) => !pending.has(video.id))
  const chosen = chosenVideos.map((video) => video.id)
  const chosenPausable = chosenVideos.filter(
    (video) => video.download_status === 'queued' || video.download_status === 'downloading',
  )
  const chosenResumable = chosenVideos.filter((video) => video.download_status === 'paused')

  const runAction = useRunAction('downloads.actionFailed')

  /** Runs an action on each chosen download, clears the choice, and says how it went: all done, or how many failed. */
  const runOnChosen = async (ids: number[], kind: BulkKind) => {
    setBulkKind(kind)
    const failures = await many(ids, kind)
    setBulkKind(null)
    if (failures > 0) {
      toast.error(t('common.someFailed', { failed: failures, total: ids.length }))
    } else {
      toast.success(t(BULK_DONE[kind], { count: ids.length }))
    }
    select.replace([])
  }

  /** Changing tab drops the choice: it only means something in the tab it was made in. */
  const changeTab = (next: Tab) => {
    setTab(next)
    select.replace([])
  }

  const handleDiscard = async () => {
    setConfirmDiscard(false)
    const ids = chosen
    await runAction(() => discardFailed(ids), t('downloads.removedDone', { count: ids.length }))
    select.replace([])
  }

  const handleDeleteSelected = async () => {
    setConfirmDeleteSelected(false)
    await runOnChosen(chosen, 'delete')
  }

  const handleCancelSelected = async () => {
    setConfirmCancelSelected(false)
    const ids = chosen
    await runAction(() => cancel(ids), t('downloads.removedDone', { count: ids.length }))
    select.replace([])
  }

  const handleRemove = async () => {
    const video = pendingRemove
    setPendingRemove(null)
    if (!video) {
      return
    }
    try {
      if (video.download_status === 'ready') await remove(video.id)
      else if (video.download_status === 'failed') await discardFailed([video.id])
      else await cancel([video.id])
      toast.success(t(video.download_status === 'ready' ? 'downloads.deletedDone' : 'downloads.removedDone', { count: 1 }))
    } catch {
      toast.error(t('downloads.deleteFailed'))
    }
  }

  return (
    <div className="downloads">
      <DownloadForm onStart={add} onStarted={() => setTab('running')} />

      <SubscriptionDownloads
        onQueued={() => {
          refresh()
          setTab('running')
        }}
      />

      {/* The tabs and the actions of the tab share one row; on a narrow screen the actions go under the tabs. */}
      <div className="downloads__head">
      <TabBar
        idPrefix="downloads"
        tabs={TABS.map((item) => ({ id: item.id, label: t(item.label), count: counts[item.id] }))}
        value={tab}
        onChange={changeTab}
      />

      {shown.length > 0 && !select.active && (
        <div className="downloads__toolbar">
          <SelectButton onClick={select.start} />

          {tab === 'failed' && failedVideos.length > 0 && (
            <Button
              onClick={() =>
                runAction(
                  () => retryAll(failedVideos.map((video) => video.id)),
                  t('downloads.retriedDone', { count: failedVideos.length }),
                )
              }
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.retryAll')}
            </Button>
          )}
        </div>
      )}
      </div>

      <div id="downloads-panel" role="tabpanel" aria-labelledby={`downloads-tab-${tab}`}>
        {loading ? null : failed ? (
          <StatusMessage error>{t('downloads.loadFailed')}</StatusMessage>
        ) : shown.length === 0 ? (
          <EmptyState icon={EMPTY_ICONS[tab]} title={t(EMPTY_KEYS[tab])} />
        ) : (
          <ul className="downloads__list">
            {shown.map((video) => (
              <DownloadRow
                key={video.id}
                video={video}
                progress={progress[video.id]}
                pending={pending.has(video.id)}
                onRemove={setPendingRemove}
                onPause={(item) => runAction(() => pause(item.id))}
                onResume={(item) => runAction(() => resume(item.id))}
                onRetry={(item) => runAction(() => retry(item.id))}
                selection={select.active ? { selected: select.has(video.id), onToggle: () => select.toggle(video.id) } : undefined}
              />
            ))}
          </ul>
        )}
      </div>

      {select.active && (
        <SelectionBar select={select} ids={shown.map((video) => video.id)} count={selectedVideos.length} progress={bulk}>
          {tab === 'running' && (
            <Button
              disabled={chosenPausable.length === 0 || bulkKind !== null}
              loading={bulkKind === 'pause'}
              onClick={() => runOnChosen(chosenPausable.map((video) => video.id), 'pause')}
            >
              <Pause size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.pauseSelected')}
            </Button>
          )}
          {tab === 'running' && (
            <Button
              disabled={chosenResumable.length === 0 || bulkKind !== null}
              loading={bulkKind === 'resume'}
              onClick={() => runOnChosen(chosenResumable.map((video) => video.id), 'resume')}
            >
              <Play size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.resumeSelected')}
            </Button>
          )}
          {tab === 'running' && (
            <Button variant="danger" disabled={chosen.length === 0 || bulkKind !== null} onClick={() => setConfirmCancelSelected(true)}>
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.deleteSelected')}
            </Button>
          )}
          {tab === 'downloaded' && (
            <Button
              variant="danger"
              disabled={chosen.length === 0 || bulkKind !== null}
              loading={bulkKind === 'delete'}
              onClick={() => setConfirmDeleteSelected(true)}
            >
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.deleteSelected')}
            </Button>
          )}
          {tab === 'failed' && (
            <Button
              disabled={chosen.length === 0 || bulkKind !== null}
              loading={bulkKind === 'retry'}
              onClick={() => runOnChosen(chosen, 'retry')}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.retrySelected')}
            </Button>
          )}
          {tab === 'failed' && (
            <Button variant="danger" disabled={chosen.length === 0 || bulkKind !== null} onClick={() => setConfirmDiscard(true)}>
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              {t('downloads.discardSelected', { count: chosen.length })}
            </Button>
          )}
        </SelectionBar>
      )}

      <ConfirmDialog
        open={confirmDiscard}
        title={t('downloads.discardTitle')}
        message={t('downloads.discardConfirm', { count: chosen.length })}
        confirmLabel={t('downloads.discardSelected', { count: chosen.length })}
        danger
        onConfirm={handleDiscard}
        onCancel={() => setConfirmDiscard(false)}
      />

      <ConfirmDialog
        open={confirmDeleteSelected}
        title={t('downloads.deleteSelectedTitle')}
        message={t('downloads.deleteSelectedConfirm', { count: chosen.length })}
        confirmLabel={t('downloads.deleteSelected')}
        danger
        onConfirm={handleDeleteSelected}
        onCancel={() => setConfirmDeleteSelected(false)}
      />

      <ConfirmDialog
        open={confirmCancelSelected}
        title={t('downloads.deleteSelectedTitle')}
        message={t('downloads.cancelSelectedConfirm', { count: chosen.length })}
        confirmLabel={t('downloads.deleteSelected')}
        danger
        onConfirm={handleCancelSelected}
        onCancel={() => setConfirmCancelSelected(false)}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title={t('downloads.deleteTitle')}
        message={
          pendingRemove
            ? t(pendingRemove.download_status === 'ready' ? 'downloads.confirmDelete' : 'downloads.confirmRemoveOne', {
                title: pendingRemove.title,
              })
            : ''
        }
        confirmLabel={t('common.delete')}
        danger
        onConfirm={handleRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  )
}

export default DownloadsModule
