import { useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'

import { useApiResource } from '../hooks/useApiResource'
import { useToast } from '../context/useToast'
import { usePreferences } from '../preferences/usePreferences'
import { DOWNLOAD_QUALITIES } from '../utils/downloadQualities'
import { pickQuality } from '../utils/pickQuality'
import { DOWNLOAD_OPTIONS_PATH, type DownloadOptions } from '../services/downloadOptions'
import { youtubeVideoUrlError } from '../utils/validation'
import { errorReason as reasonOf } from '../services/api'
import { checkDownload, type DownloadCheck, type DownloadRequest } from '../services/downloads'
import Button from './Button'
import TextInput from './TextInput'
import ConfirmDialog from './ConfirmDialog'
import Select from './Select'
import StatusMessage from './StatusMessage'
import './Checkbox.css'
import './DownloadsModule.css'

interface DownloadFormProps {
  /** Starts the download. */
  onStart: (request: DownloadRequest) => Promise<unknown>
  /** Called once the download has started, so the list can show it. */
  onStarted: () => void
}

/** Form that starts a download: the URL is checked first, which gives the qualities the video can be downloaded at and whether it is already stored. */
function DownloadForm({ onStart, onStarted }: DownloadFormProps) {
  const { t } = usePreferences()
  const [url, setUrl] = useState('')
  const [check, setCheck] = useState<DownloadCheck | null>(null)
  const defaults = useApiResource<DownloadOptions>(DOWNLOAD_OPTIONS_PATH)
  const defaultQuality = defaults.data?.default_quality ?? 360
  const [quality, setQuality] = useState(360)
  const [audioOnly, setAudioOnly] = useState(false)
  const [checking, setChecking] = useState(false)
  const [starting, setStarting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formDetail, setFormDetail] = useState<string | null>(null)
  const [urlInvalid, setUrlInvalid] = useState(false)
  const toast = useToast()
  const [savedDialogOpen, setSavedDialogOpen] = useState(false)

  const trimmed = url.trim()
  const status = check?.download_status ?? null
  const alreadyStored = status === 'ready'
  const alreadyInList = status === 'queued' || status === 'downloading' || status === 'paused'
  const wasDeleted = status === 'deleted'
  const canStart = check !== null && !alreadyStored && !alreadyInList && !wasDeleted

  const handleUrlChange = (value: string) => {
    setUrl(value)
    setCheck(null)
    setFormError(null)
    setFormDetail(null)
    setUrlInvalid(false)
  }

  const handleCheck = async (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed) {
      return
    }
    const problem = youtubeVideoUrlError(trimmed, t)
    if (problem) {
      setUrlInvalid(true)
      setFormError(problem)
      return
    }
    setChecking(true)
    setFormError(null)
    setFormDetail(null)
    try {
      const result = await checkDownload(trimmed)
      setCheck(result)
      setQuality(pickQuality(DOWNLOAD_QUALITIES, defaultQuality))
      setSavedDialogOpen(result.download_status === 'ready')
    } catch (error) {
      setCheck(null)
      setFormError(t('downloads.checkFailed'))
      setFormDetail(reasonOf(error))
    } finally {
      setChecking(false)
    }
  }

  const handleStart = async () => {
    setStarting(true)
    setFormError(null)
    setFormDetail(null)
    try {
      await onStart({ url: trimmed, quality, audio_only: audioOnly })
      setUrl('')
      setCheck(null)
      setAudioOnly(false)
      toast.success(t('downloads.started'))
      onStarted()
    } catch (error) {
      setFormError(t('downloads.startFailed'))
      setFormDetail(reasonOf(error))
    } finally {
      setStarting(false)
    }
  }

  return (
    <form className="downloads__form" onSubmit={handleCheck}>
      <label className="downloads__label" htmlFor="downloads-url">
        {t('downloads.url')}
      </label>
      <div className="downloads__row">
        <TextInput
          id="downloads-url"
          data-testid="download-url-input"
          className="downloads__url"
          type="text"
          invalid={urlInvalid}
          value={url}
          placeholder={t('downloads.urlPlaceholder')}
          autoComplete="off"
          onChange={(event) => handleUrlChange(event.target.value)}
        />
        <Button type="submit" data-testid="download-url-submit" disabled={!trimmed || checking} loading={checking}>
          {t('downloads.checkQualities')}
        </Button>
      </div>

      <ConfirmDialog
        open={savedDialogOpen}
        title={t('downloads.alreadySavedTitle')}
        message={t('downloads.alreadySaved')}
        confirmLabel={t('common.understood')}
        singleAction
        onConfirm={() => setSavedDialogOpen(false)}
        onCancel={() => setSavedDialogOpen(false)}
      />

      {check && alreadyInList && (
        <StatusMessage role="status">{t('downloads.alreadyQueued')}</StatusMessage>
      )}

      {check && wasDeleted && (
        <StatusMessage role="status">{t('downloads.downloadedBefore')}</StatusMessage>
      )}

      {check && canStart && (
        <div className="downloads__options">
          <div className="downloads__field">
            <span>{t('downloads.quality')}</span>
            <Select
              value={quality}
              label={t('downloads.quality')}
              disabled={audioOnly}
              options={DOWNLOAD_QUALITIES.map((height) => ({ value: height, label: `${height}p` }))}
              onChange={setQuality}
            />
          </div>

          <label className="downloads__check">
            <input className="checkbox" type="checkbox" checked={audioOnly} onChange={(event) => setAudioOnly(event.target.checked)} />
            <span>{t('downloads.audioOnly')}</span>
          </label>

          <Button variant="primary" disabled={starting} loading={starting} onClick={handleStart}>
            <Download size={18} strokeWidth={2} aria-hidden="true" />
            <span>{t('downloads.start')}</span>
          </Button>
        </div>
      )}

      {formError && <StatusMessage error role="alert" testId="download-form-error" detail={formDetail}>{formError}</StatusMessage>}
    </form>
  )
}

export default DownloadForm
