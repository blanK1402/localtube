import { usePreferences } from '../preferences/usePreferences'
import type { DownloadProgress } from '../services/downloads'
import { formatBytes } from '../utils/formatBytes'
import { formatDuration } from '../utils/formatDuration'
import { joinDot } from '../utils/joinDot'
import { percentOf } from '../utils/percentOf'
import ProgressBar from './ProgressBar'
import './DownloadsModule.css'

/** Bar with the percentage, sizes, speed and time left of a download in progress. */
function ProgressDetails({ progress }: { progress: DownloadProgress | undefined }) {
  const { language, t } = usePreferences()

  if (!progress) {
    return <span className="downloads__progress-text">{t('downloads.preparing')}</span>
  }

  const { downloaded_bytes: done, total_bytes: total } = progress
  const percent = percentOf(done, total)
  const sizes =
    done === null
      ? null
      : total
        ? `${formatBytes(done, language)} / ${formatBytes(total, language)}`
        : formatBytes(done, language)
  const details = joinDot([
    percent !== null ? `${percent}%` : null,
    sizes,
    progress.speed ? `${formatBytes(progress.speed, language)}/s` : null,
    progress.eta ? t('downloads.remaining', { time: formatDuration(progress.eta) }) : null,
  ])

  return (
    <span className="downloads__progress">
      <ProgressBar percent={percent} />
      <span className="downloads__progress-text">{details}</span>
    </span>
  )
}

export default ProgressDetails
