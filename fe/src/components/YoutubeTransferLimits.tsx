import { useApiResource } from '../hooks/useApiResource'
import { usePreferences } from '../preferences/usePreferences'
import {
  DOWNLOAD_OPTIONS_PATH,
  MAX_DOWNLOAD_WORKERS,
  saveDownloadOptions,
  type DownloadOptions,
} from '../services/downloadOptions'
import TransferLimitsDialog from './TransferLimitsDialog'

/** The workers and speed limit of the YouTube downloads, for the header of the downloads page. */
function YoutubeTransferLimits() {
  const { t } = usePreferences()
  const options = useApiResource<DownloadOptions>(DOWNLOAD_OPTIONS_PATH)

  return (
    <TransferLimitsDialog
      idPrefix="limits-youtube"
      workers={options.data?.workers}
      speedLimit={options.data?.speed_limit}
      maxWorkers={MAX_DOWNLOAD_WORKERS}
      workersLabel={t('limits.youtube.workers')}
      workersHint={t('limits.youtube.workersHint')}
      speedHint={t('limits.youtube.speedHint')}
      onSave={async (change) => {
        options.setData(await saveDownloadOptions({ workers: change.workers, speed_limit: change.speedLimit }))
      }}
    />
  )
}

export default YoutubeTransferLimits
