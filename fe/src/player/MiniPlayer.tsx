import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Maximize2, Pause, Play, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'

import { VIDEO_PARAM, WATCH_PATH } from '../pages/WatchRoute'
import { usePreferences } from '../preferences/usePreferences'
import { downloadFileUrl } from '../services/downloads'
import { useMiniPlayer, useMiniPlayerActions, type MiniState } from './useMiniPlayer'
import { clearParking } from './videoHandoff'
import './MiniPlayer.css'

/** Time the buttons stay on screen after a tap, when nothing else is tapped. */
const BUTTONS_MS = 3000

/** Small floating player of a video that was dragged down from the watch page. */
function MiniPlayer() {
  const { mini } = useMiniPlayer()
  const { pathname } = useLocation()
  if (!mini || pathname === WATCH_PATH) {
    return null
  }
  return <MiniPlayerView mini={mini} />
}

function MiniPlayerView({ mini }: { mini: MiniState }) {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const { expand, close } = useMiniPlayerActions()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)
  const [pressCount, setPressCount] = useState(0)
  const adopted = mini.element
  const [playing, setPlaying] = useState(() => (adopted ? !adopted.paused : false))

  useLayoutEffect(() => {
    const slot = slotRef.current
    if (!adopted || !slot) {
      return
    }
    slot.appendChild(adopted)
    clearParking()
    videoRef.current = adopted

    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    adopted.addEventListener('play', onPlay)
    adopted.addEventListener('pause', onPause)
    adopted.addEventListener('ended', close)
    adopted.addEventListener('error', close)
    return () => {
      adopted.removeEventListener('play', onPlay)
      adopted.removeEventListener('pause', onPause)
      adopted.removeEventListener('ended', close)
      adopted.removeEventListener('error', close)
      videoRef.current = null
      window.setTimeout(() => {
        if (!adopted.isConnected) {
          adopted.removeAttribute('src')
          adopted.load()
          close()
        }
      })
    }
  }, [adopted, close])

  useEffect(() => {
    if (!active) {
      return
    }
    const timer = window.setTimeout(() => setActive(false), BUTTONS_MS)
    return () => window.clearTimeout(timer)
  }, [active, pressCount])

  const { video, startAt } = mini

  const handleExpand = () => {
    const time = videoRef.current?.currentTime ?? startAt
    expand(video.video_id, time, adopted)
    navigate(`${WATCH_PATH}?${VIDEO_PARAM}=${encodeURIComponent(video.video_id)}`, { state: { video } })
  }

  const press = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    setActive(true)
    setPressCount((count) => count + 1)
  }

  const togglePlay = () => {
    const element = videoRef.current
    if (!element) {
      return
    }
    if (element.paused) {
      element.play().catch(() => undefined)
    } else {
      element.pause()
    }
  }

  return (
    // A tap shows the buttons; a keyboard reaches them with Tab, so this tap is only a shortcut.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className={active ? 'mini-player mini-player--active' : 'mini-player'}
      onClick={() => setActive((previous) => !previous)}
    >
      {adopted ? (
        <div ref={slotRef} className="mini-player__slot" />
      ) : (
      <video
        ref={videoRef}
        className="mini-player__video"
        src={downloadFileUrl(video.id)}
        autoPlay
        playsInline
        onLoadedMetadata={(event) => {
          event.currentTarget.currentTime = startAt
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={close}
        onError={close}
      />
      )}
      <div className="mini-player__actions">
        <button
          type="button"
          className="mini-player__button"
          aria-label={t('player.expandVideo')}
          title={t('player.expandVideo')}
          onClick={(event) => {
            press(event)
            handleExpand()
          }}
        >
          <Maximize2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="mini-player__button"
          aria-label={t('player.closeMini')}
          title={t('player.closeMini')}
          onClick={(event) => {
            press(event)
            close()
          }}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Play and pause sit in the middle of the video, the one control a reader needs most. */}
      <div className="mini-player__center">
        <button
          type="button"
          className="mini-player__button mini-player__button--center"
          aria-label={playing ? t('player.pause') : t('player.play')}
          title={playing ? t('player.pause') : t('player.play')}
          onClick={(event) => {
            press(event)
            togglePlay()
          }}
        >
          {playing ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}

export default MiniPlayer
