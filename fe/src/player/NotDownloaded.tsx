import { useEffect, useState } from 'react'
import { Download, Pause, Play, RotateCcw, SearchX } from 'lucide-react'

import Button from '../components/Button'
import ProgressDetails from '../components/DownloadProgressDetails'
import Select from '../components/Select'
import StatusMessage from '../components/StatusMessage'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { useUser } from '../context/useUser'
import {
  checkDownload,
  fetchProgress,
  pauseDownload,
  resumeDownload,
  retryDownload,
  startDownload,
  type DownloadCheck,
  type DownloadProgress,
  type DownloadStatus,
} from '../services/downloads'
import { useApiResource } from '../hooks/useApiResource'
import { DOWNLOAD_OPTIONS_PATH, type DownloadOptions } from '../services/downloadOptions'
import type { Video } from '../types/video'
import { DOWNLOAD_QUALITIES } from '../utils/downloadQualities'
import { pickQuality } from '../utils/pickQuality'
import './NotDownloaded.css'

/** The word that says where a video in the list is. */
const QUEUE_STATUS = {
  queued: 'downloads.statusQueued',
  downloading: 'downloads.statusDownloading',
  paused: 'downloads.statusPaused',
} as const satisfies Record<'queued' | 'downloading' | 'paused', MessageKey>

interface NotDownloadedProps {
  video: Video
}

/**
 * Shown in place of the player when the video is not stored on this PC. It never plays the
 * YouTube player: it says the video is not here, and offers to download it at a chosen quality.
 */
function NotDownloaded({ video }: NotDownloadedProps) {
  const { t } = usePreferences()
  const { isAdmin } = useUser()
  const defaults = useApiResource<DownloadOptions>(DOWNLOAD_OPTIONS_PATH)
  const [check, setCheck] = useState<DownloadCheck | null>(null)
  const [checkFailed, setCheckFailed] = useState(false)
  /** The height the user picked; until then, the default of the settings. */
  const [chosen, setChosen] = useState<number | null>(null)
  const quality = chosen ?? pickQuality(DOWNLOAD_QUALITIES, defaults.data?.default_quality ?? 360)
  const [starting, setStarting] = useState(false)
  const [started, setStarted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The status after an action taken here (pause, resume, retry); it replaces the one the check read. */
  const [changed, setChanged] = useState<DownloadStatus | null>(null)
  const [acting, setActing] = useState(false)
  const [progress, setProgress] = useState<DownloadProgress | undefined>(undefined)

  // Each video asks for its own qualities; a new video starts from scratch.
  useEffect(() => {
    let current = true
    setCheck(null)
    setCheckFailed(false)
    setStarted(false)
    setError(null)
    setChanged(null)
    setProgress(undefined)
    checkDownload(video.url)
      .then((result) => {
        if (current) {
          setCheck(result)
        }
      })
      .catch(() => {
        if (current) {
          setCheckFailed(true)
        }
      })
    return () => {
      current = false
    }
    // The check only reads the status of the video: the qualities are known without it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.video_id, video.url])

  const start = async () => {
    setStarting(true)
    setError(null)
    try {
      await startDownload({ url: video.url, quality, audio_only: false })
      setStarted(true)
    } catch {
      setError(t('downloads.startFailed'))
    } finally {
      setStarting(false)
    }
  }

  /** Pauses, resumes or retries this video's download, and shows the status it ends in. */
  const change = async (action: (id: number) => Promise<Video>) => {
    setActing(true)
    setError(null)
    try {
      const updated = await action(video.id)
      setChanged(updated.download_status)
    } catch {
      setError(t('downloads.actionFailed'))
    } finally {
      setActing(false)
    }
  }

  const status = changed ?? check?.download_status ?? null

  // While it is in the list, asks how far it is every 2 s; when it leaves the running ones, reads the status again.
  const running = isAdmin && (status === 'queued' || status === 'downloading')
  useEffect(() => {
    if (!running) {
      return
    }
    let current = true
    let seen = false
    const poll = async () => {
      try {
        const entry = (await fetchProgress()).find((item) => item.id === video.id)
        if (!current) {
          return
        }
        setProgress(entry)
        if (entry) {
          seen = true
        } else if (seen) {
          const result = await checkDownload(video.url)
          if (current) {
            setChanged(result.download_status)
          }
        }
      } catch {
        // The next poll tries again.
      }
    }
    poll()
    const timer = window.setInterval(poll, 2000)
    return () => {
      current = false
      window.clearInterval(timer)
    }
  }, [running, video.id, video.url])
  const inQueue = status === 'queued' || status === 'downloading' || status === 'paused'
  /** The quality can be picked at once; the download waits for the status of the video. */
  const offering = !started && !inQueue && status !== 'ready' && status !== 'deleted' && status !== 'failed'

  let notice: string | null = null
  if (checkFailed) {
    notice = t('player.checkFailed')
  } else if (started) {
    notice = t('downloads.started')
  } else if (inQueue) {
    notice = `${t('downloads.inList')} ${t(QUEUE_STATUS[status])}`
  } else if (status === 'failed') {
    notice = t('downloads.statusFailed')
  } else if (status === 'ready') {
    notice = changed === 'ready' ? t('downloads.statusReady') : t('player.unplayable')
  } else if (status === 'deleted') {
    notice = t('downloads.downloadedBefore')
  }

  const thumbnail = video.thumbnail_url

  return (
    <div className="not-downloaded">
      {thumbnail && (
        <div className="not-downloaded__backdrop" style={{ backgroundImage: `url("${thumbnail}")` }} aria-hidden="true" />
      )}
      <div className="not-downloaded__card">
        <SearchX size={40} strokeWidth={1.8} aria-hidden="true" className="not-downloaded__icon" />
        <h2 className="not-downloaded__title">{t('player.notDownloaded')}</h2>
        <p className="not-downloaded__hint">{t('player.notDownloadedHint')}</p>

        {notice && <StatusMessage role="status">{notice}</StatusMessage>}

        {offering && (
          <div className="not-downloaded__download">
            <div className="not-downloaded__field">
              <Select
                className="not-downloaded__select"
                value={quality}
                label={t('downloads.quality')}
                options={DOWNLOAD_QUALITIES.map((height) => ({ value: height, label: `${height}p` }))}
                onChange={setChosen}
              />
            </div>
            <Button
              variant="primary"
              className="not-downloaded__start"
              disabled={check === null}
              loading={starting}
              onClick={start}
            >
              <Download size={18} strokeWidth={2} aria-hidden="true" />
              <span>{t('downloads.start')}</span>
            </Button>
          </div>
        )}

        {running && (status === 'downloading' || progress) && (
          <div className="not-downloaded__progress">
            <ProgressDetails progress={progress} />
          </div>
        )}

        {changed === 'ready' && (
          <div className="not-downloaded__actions">
            <Button variant="primary" onClick={() => window.location.reload()}>
              <Play size={18} strokeWidth={2} aria-hidden="true" />
              <span>{t('downloads.watchNow')}</span>
            </Button>
          </div>
        )}

        {isAdmin && (inQueue || status === 'failed') && (
          <div className="not-downloaded__actions">
            {(status === 'queued' || status === 'downloading') && (
              <Button disabled={acting} onClick={() => change(pauseDownload)}>
                <Pause size={18} strokeWidth={2} aria-hidden="true" />
                <span>{t('downloads.pauseThis')}</span>
              </Button>
            )}
            {status === 'paused' && (
              <Button variant="primary" disabled={acting} onClick={() => change(resumeDownload)}>
                <Play size={18} strokeWidth={2} aria-hidden="true" />
                <span>{t('downloads.resumeThis')}</span>
              </Button>
            )}
            {status === 'failed' && (
              <Button variant="primary" disabled={acting} onClick={() => change(retryDownload)}>
                <RotateCcw size={18} strokeWidth={2} aria-hidden="true" />
                <span>{t('downloads.retryThis')}</span>
              </Button>
            )}
          </div>
        )}

        {error && <StatusMessage error role="alert">{error}</StatusMessage>}
      </div>
    </div>
  )
}

export default NotDownloaded
