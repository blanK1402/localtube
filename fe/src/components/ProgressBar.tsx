import './DownloadsModule.css'

/** Bar of a download: `percent` from 0 to 100, or `null` while its progress is unknown (it keeps moving). */
function ProgressBar({ percent }: { percent: number | null }) {
  const value = percent === null ? undefined : Math.round(percent)
  return (
    <span className="downloads__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span
        className={value === undefined ? 'downloads__bar-fill downloads__bar-fill--indeterminate' : 'downloads__bar-fill'}
        style={value === undefined ? undefined : { width: `${value}%` }}
      />
    </span>
  )
}

export default ProgressBar
