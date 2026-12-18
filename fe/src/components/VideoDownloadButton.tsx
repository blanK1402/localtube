import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Download } from 'lucide-react'

import type { MessageKey } from '../i18n'
import { useToast } from '../context/useToast'
import { usePreferences } from '../preferences/usePreferences'
import { getDownloadOptions } from '../services/downloadOptions'
import { checkDownload, startDownload, type DownloadStatus } from '../services/downloads'
import type { Video } from '../types/video'
import { pickQuality } from '../utils/pickQuality'
import StatusMessage from './StatusMessage'
import './VideoDownloadButton.css'

/** Width of the popover, and the room it needs below or above the button before it flips. */
const POPOVER_WIDTH = 160
const POPOVER_HEIGHT = 230

/** Statuses that already mean the video is stored or queued: nothing more to start. */
const BLOCKED_BY: Partial<Record<DownloadStatus, MessageKey>> = {
  queued: 'downloads.alreadyQueued',
  downloading: 'downloads.alreadyQueued',
  paused: 'downloads.alreadyQueued',
  ready: 'downloads.alreadySaved',
  deleted: 'downloads.downloadedBefore',
}

interface VideoDownloadButtonProps {
  video: Video
  /** The video is already stored, queued or in another state: the button shows but cannot be pressed. */
  disabled?: boolean
  /** The download was queued from here. */
  onStarted?: () => void
}

/**
 * Round button at the foot of a card, next to the title. It opens a popover with the
 * qualities the video has, the best one at or below the default preselected, and starts the
 * download. The download joins the queue: the ones running are not touched.
 */
function VideoDownloadButton({ video, disabled = false, onStarted }: VideoDownloadButtonProps) {
  const { t } = usePreferences()
  const toast = useToast()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  /** Where the popover is drawn, fixed to the screen so no box the card sits in clips it. */
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const [qualities, setQualities] = useState<number[]>([])
  const [quality, setQuality] = useState<number | null>(null)
  const [blocked, setBlocked] = useState<MessageKey | null>(null)
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [queued, setQueued] = useState(false)

  const url = video.url

  // Reads the qualities and the default when the popover opens; the server has the say on both.
  useEffect(() => {
    if (!open) {
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    setBlocked(null)
    Promise.all([checkDownload(url), getDownloadOptions()])
      .then(([check, options]) => {
        if (!active) {
          return
        }
        const status = check.download_status
        const reason = status ? BLOCKED_BY[status] : undefined
        const sorted = [...check.qualities].sort((a, b) => b - a)
        setBlocked(reason ?? null)
        setQualities(sorted)
        setQuality(sorted.length > 0 ? pickQuality(sorted, options.default_quality) : null)
      })
      .catch(() => {
        if (active) {
          setError(t('downloads.checkFailed'))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
    // Only the open state and the url decide what is read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, url])

  // Keeps the popover next to the button while the page scrolls or resizes; flips above near the bottom.
  useEffect(() => {
    if (!open) {
      return
    }
    const align = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) {
        return
      }
      const left = Math.max(8, Math.min(rect.right - POPOVER_WIDTH, window.innerWidth - POPOVER_WIDTH - 8))
      if (rect.bottom + POPOVER_HEIGHT > window.innerHeight) {
        setPlace({ left, bottom: window.innerHeight - rect.top + 6 })
      } else {
        setPlace({ left, top: rect.bottom + 6 })
      }
    }
    align()
    window.addEventListener('resize', align)
    window.addEventListener('scroll', align, true)
    return () => {
      window.removeEventListener('resize', align)
      window.removeEventListener('scroll', align, true)
    }
  }, [open])

  // A press outside the button and the popover closes it; Escape too.
  useEffect(() => {
    if (!open) {
      return
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const start = async () => {
    if (quality === null) {
      return
    }
    setStarting(true)
    setError(null)
    try {
      await startDownload({ url, quality, audio_only: false })
      setQueued(true)
      toast.success(t('downloads.started'))
      onStarted?.()
      setOpen(false)
    } catch {
      setError(t('downloads.startFailed'))
    } finally {
      setStarting(false)
    }
  }

  const showStart = !loading && !error && blocked === null && qualities.length > 0

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="video-download__trigger"
        title={t('home.downloadVideo')}
        aria-label={t('home.downloadVideo')}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={queued || disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <span key={queued ? 'queued' : 'idle'} className="icon-swap">
          {queued ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <Download size={16} strokeWidth={2} aria-hidden="true" />}
        </span>
      </button>

      {open && place && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={t('home.downloadVideo')}
          className="video-download__popover"
          style={{ left: place.left, top: place.top, bottom: place.bottom, width: POPOVER_WIDTH }}
        >
          {loading && <p className="video-download__hint">{t('downloads.checking')}</p>}
          {error && <StatusMessage error role="alert">{error}</StatusMessage>}
          {blocked && <StatusMessage role="status">{t(blocked)}</StatusMessage>}

          {showStart && (
            <>
              <div className="video-download__qualities" role="group" aria-label={t('downloads.quality')}>
                {qualities.map((height) => {
                  const selected = height === quality
                  return (
                    <div key={height} className="video-download__row">
                      <button
                        type="button"
                        className="video-download__quality"
                        aria-pressed={selected}
                        onClick={() => setQuality(height)}
                      >
                        {height}p
                      </button>
                      {/* Enabled only on the selected row: pressing it starts the download at that quality. */}
                      <button
                        type="button"
                        className="video-download__go"
                        title={t('downloads.start')}
                        aria-label={`${t('downloads.start')} ${height}p`}
                        disabled={!selected || starting}
                        aria-busy={selected && starting}
                        onClick={start}
                      >
                        {selected && starting ? (
                          <span className="spinner spinner--sm" aria-hidden="true" />
                        ) : (
                          <Download size={13} strokeWidth={2.2} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}

export default VideoDownloadButton
