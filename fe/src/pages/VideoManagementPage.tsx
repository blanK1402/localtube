import { SlidersHorizontal } from 'lucide-react'
import ManagedVideoList from '../components/ManagedVideoList'
import PageHeader from '../components/PageHeader'
import StatusMessage from '../components/StatusMessage'
import { useApiResource } from '../hooks/useApiResource'
import { usePersistedState } from '../hooks/usePersistedState'
import { oneOf } from '../utils/oneOf'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { SUMMARY_PATH, type ManagedStatus, type ManagedWatched, type ManagementSummary } from '../services/videoManagement'
import { formatBytes } from '../utils/formatBytes'
import './VideoManagementPage.css'

const STATE_TABS: { id: ManagedStatus; label: MessageKey; count: keyof ManagementSummary }[] = [
  { id: 'all', label: 'management.statAll', count: 'total' },
  { id: 'downloaded', label: 'management.statDownloaded', count: 'downloaded' },
  { id: 'stored', label: 'management.statStored', count: 'stored' },
  { id: 'in_progress', label: 'management.statInProgress', count: 'in_progress' },
]

const STATUSES = ['all', 'downloaded', 'stored', 'in_progress'] as const satisfies readonly ManagedStatus[]
const WATCHED = ['all', 'yes', 'no'] as const satisfies readonly ManagedWatched[]

/** Video management, `/management`: the stored videos by state, and a list to delete them. */
function VideoManagementPage() {
  const { t, language } = usePreferences()
  const summary = useApiResource<ManagementSummary>(SUMMARY_PATH)
  // The filters are kept on the device, so the page opens with the last ones picked.
  const [status, setStatus] = usePersistedState<ManagedStatus>('managementStatus', 'all', oneOf(STATUSES))
  const [watched, setWatched] = usePersistedState<ManagedWatched>('managementWatched', 'all', oneOf(WATCHED))

  const numbers = new Intl.NumberFormat(language)
  const data = summary.data

  // "In progress" only shows while something is downloading or failed, or while it is chosen.
  // Each choice names its count, once the summary has loaded.
  const statusOptions: { value: ManagedStatus; label: string }[] = STATE_TABS.filter(
    (item) => item.id !== 'in_progress' || status === 'in_progress' || (data?.in_progress ?? 0) > 0,
  ).map((item) => ({
    value: item.id,
    label: data ? `${t(item.label)} (${numbers.format(data[item.count])})` : t(item.label),
  }))

  return (
    <div className="management-page">
      <PageHeader
        title={t('management.title')}
        icon={SlidersHorizontal}
        subtitle={
          data
            ? t('management.subtitleSize', { size: formatBytes(data.downloaded_bytes, language) })
            : t('management.subtitle')
        }
      />

      {summary.error && (
        <StatusMessage error role="alert" onRetry={summary.reload}>
          {t('management.loadFailed')}
        </StatusMessage>
      )}

      <ManagedVideoList
        statusOptions={statusOptions}
        status={status}
        onStatusChange={setStatus}
        watched={watched}
        onWatchedChange={setWatched}
        onChanged={summary.reload}
      />
    </div>
  )
}

export default VideoManagementPage
