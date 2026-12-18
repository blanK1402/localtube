import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Volume1, Volume2, VolumeX } from 'lucide-react'

import { useUser } from '../context/useUser'
import { useMediaTracks } from '../hooks/useMediaTracks'
import { useTimer } from '../hooks/useTimer'
import { useWatchProgress, type WatchResource } from '../hooks/useWatchProgress'
import { usePreferences } from '../preferences/usePreferences'
import { fileUrl, type MediaKind } from '../services/mediaTracks'
import { takeShortElement } from './shortPreloader'
import { useMiniPlayerActions, type ReturningVideo } from './useMiniPlayer'
import { subtitleSources, syncSubtitleTracks } from './subtitleTracks'
import {
  canMinimizeByDrag,
  clearParking,
  coverBackdrop,
  dimBackdrop,
  flyParked,
  miniPlayerRect,
  parkVideo,
  revealBackdrop,
} from './videoHandoff'
import { VIDEO_FORMAT, type Video } from '../types/video'
import PlayerInfo from './PlayerInfo'
import LocalPlayerControls from './LocalPlayerControls'
import LocalPlayerOverlays from './LocalPlayerOverlays'
import { useVideoActions } from '../hooks/useVideoActions'
import {
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  COVER_MS,
  DOUBLE_TAP_MS,
  DOUBLE_TAP_SEEK,
  FLASH_MS,
  FLY_EASING,
  FLY_MS,
  GROW_EASING,
  GROW_MS,
  HIDE_CONTROLS_MS,
  HOLD_RATE,
  LEVEL_DRAG_FRACTION,
  LEVEL_MS,
  LONG_PRESS_MS,
  MAX_DRAG_PX,
  MIN_FLY_MS,
  MIN_TRAVEL_PX,
  SEEK_STEP,
  SHORT_FEEDBACK_MS,
  SWIPE_DOWN_PX,
  TAP_GUARD_MS,
  TAP_SLOP_PX,
  clamp,
  createVideo,
  rangeStyle,
  shrinkProgress,
  shrinkTransform,
  type Flash,
  type LevelDrag,
  type LevelIndicator,
  type ShortFeedback,
  type ShrinkPath,
} from './localPlayerShared'
import './LocalPlayer.css'

interface LocalPlayerProps {
  /** A downloaded YouTube video. */
  video: Video
  onEnded: () => void
  /** Called when the file cannot be played, so the caller can use the YouTube player. */
  onError?: () => void
  /** Called when the video is dragged down. */
  onSwipeDown?: (time: number, element: HTMLVideoElement, landing: Promise<void>) => boolean
  /** Starts again from the beginning when it ends, instead of calling `onEnded`. */
  loop?: boolean
  /** A Short: called on a double tap, which likes or unlikes it. */
  onDoubleTap?: () => void
  /** A Short: whether the reader likes it now, for the centre icon of a double tap. */
  liked?: boolean
  /** Called on each time update, with the position and the length in seconds (a Short's preloading follows it). */
  onProgress?: (time: number, duration: number) => void
}

/** Plays the file downloaded to this machine, streamed by the API. */
function LocalPlayer({
  video,
  onEnded,
  onError,
  onSwipeDown,
  loop = false,
  onDoubleTap,
  liked = false,
  onProgress,
}: LocalPlayerProps) {
  const { t } = usePreferences()
  const { takeResume, takeReturning } = useMiniPlayerActions()
  const remote: Video | null = video
  const mediaKind: MediaKind = 'video'
  const mediaId = video.id
  /** The mini player and the watch positions of a YouTube video are keyed by its YouTube id. */
  const miniKey = remote ? remote.video_id : null
  const resource: WatchResource = 'watched-videos'
  const ready = video.download_status === 'ready'
  const isShort = remote !== null && remote.format === VIDEO_FORMAT.SHORT
  /** A Short's YouTube id, when it may have been fetched ahead; see shortPreloader. */
  const aheadId = isShort && remote ? remote.video_id : null
  const frameRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const owned = useRef<{ element: HTMLVideoElement; returning: ReturningVideo | null } | null>(null)
  const grown = useRef(false)
  const onEndedRef = useRef(onEnded)
  const onErrorRef = useRef(onError)
  const onProgressRef = useRef(onProgress)
  const pressTimer = useTimer()
  const boosting = useRef(false)
  const actions = useVideoActions(remote)
  const hideTimer = useTimer()
  const touchInput = useRef(false)
  const pressing = useRef(false)
  const pressStart = useRef({ x: 0, y: 0 })
  const lastTapTime = useRef(0)
  const shortTap = useTimer()
  const shortFeedbackTimer = useTimer()
  const [shortFeedback, setShortFeedback] = useState<ShortFeedback | null>(null)
  const flashTimer = useTimer()
  const sideDrag = useRef<LevelDrag | null>(null)
  const levelTimer = useTimer()

  const [playing, setPlaying] = useState(false)
  const [brightness, setBrightness] = useState(1)
  const [level, setLevel] = useState<LevelIndicator | null>(null)
  const [started, setStarted] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [landscape, setLandscape] = useState(() => window.matchMedia('(orientation: landscape)').matches)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [flash, setFlashState] = useState<Flash | null>(null)
  /** The audio track playing, by its index, and the subtitle track showing (null: none). */
  const [audio, setAudio] = useState(0)
  const [subtitle, setSubtitle] = useState<string | null>(null)
  /** While the track menu is open the controls stay up, so the menu does not vanish under the press. */
  const [menuOpen, setMenuOpen] = useState(false)
  /** The end screen is up: set when the video ends, cleared when it plays again or is dismissed. */
  const { tracks, reload: reloadTracks } = useMediaTracks(mediaKind, mediaId, ready === true && !isShort)
  const { isAdmin } = useUser()
  /** The video for the subtitle search of the track menu: only administrators can use OpenSubtitles. */
  const subtitleTarget = isAdmin ? { source: 'yt' as const, item_id: mediaId } : undefined
  /** The subtitle tracks known when a subtitle was saved: the one that is new after the reload is shown. */
  const knownSubtitles = useRef<Set<string> | null>(null)
  /** Where the video was when its audio track changed, to go on from there. */
  const switching = useRef<{ time: number; playing: boolean } | null>(null)
  const dragOffset = useRef(0)
  const dragFrame = useRef<number | undefined>(undefined)
  const shrinkPath = useRef<ShrinkPath | null>(null)
  const flying = useRef(false)
  /** The bottom bar: hidden, it must not keep the focus or take touches. */
  const controlsRef = useRef<HTMLDivElement>(null)
  /** A finger is on the progress bar: the bar stays up until it is let go. */
  const scrubbing = useRef(false)
  /** Set for a moment after a tap shows the bar (see TAP_GUARD_MS). */
  const [tapGuard, setTapGuard] = useState(false)
  const tapGuardTimer = useTimer()

  useEffect(() => {
    onEndedRef.current = onEnded
    onErrorRef.current = onError
    onProgressRef.current = onProgress
  })

  useLayoutEffect(() => {
    const slot = slotRef.current
    const frame = frameRef.current
    if (!slot || !frame) {
      return
    }
    if (!owned.current) {
      const returning = miniKey !== null ? takeReturning(miniKey) : null
      // A Short fetched ahead (see shortPreloader) starts at once, from its first frame.
      const ahead = !returning && aheadId !== null ? takeShortElement(aheadId) : null
      if (ahead) {
        ahead.muted = false
        ahead.currentTime = 0
        void ahead.play().catch(() => undefined)
      }
      owned.current = { element: returning?.element ?? ahead ?? createVideo(fileUrl(mediaKind, mediaId)), returning }
    }
    const { element, returning } = owned.current
    element.className = 'local-player__video'
    element.loop = loop
    slot.appendChild(element)
    videoRef.current = element
    if (!returning || grown.current) {
      return
    }
    grown.current = true
    clearParking()
    window.scrollTo(0, 0)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const path = { start: frame.getBoundingClientRect(), target: returning.from }
    frame.style.zIndex = '55'
    frame.classList.add('local-player--dragging')
    const done = () => {
      frame.style.zIndex = ''
      frame.classList.remove('local-player--dragging')
    }
    frame
      .animate([{ transform: shrinkTransform(path, 1) }, { transform: 'none' }], { duration: GROW_MS, easing: GROW_EASING })
      .finished.then(done, done)
  }, [loop, takeReturning, mediaKind, mediaId, miniKey, aheadId])

  useEffect(() => {
    const element = videoRef.current
    if (!element) {
      return
    }
    const readDuration = () => setDuration(Number.isFinite(element.duration) ? element.duration : 0)
    const readTime = () => {
      setCurrent(element.currentTime)
      onProgressRef.current?.(element.currentTime, Number.isFinite(element.duration) ? element.duration : 0)
    }
    const readVolume = () => {
      setVolume(element.volume)
      setMuted(element.muted)
    }
    const onPlay = () => {
      setPlaying(true)
      setStarted(true)
    }
    const onPause = () => {
      setPlaying(false)
      setControlsVisible(true)
    }
    const onLoadedMetadata = () => {
      readDuration()
      const resume = switching.current
      if (resume) {
        switching.current = null
        element.currentTime = resume.time
        if (resume.playing) {
          void element.play().catch(() => undefined)
        }
        return
      }
      const resumeAt = miniKey !== null ? takeResume(miniKey) : null
      if (resumeAt !== null) {
        element.currentTime = resumeAt
      }
    }
    const onEndedEvent = () => {
      onEndedRef.current()
    }
    const onErrorEvent = () => onErrorRef.current?.()

    const listeners: [string, () => void][] = [
      ['play', onPlay],
      ['pause', onPause],
      ['timeupdate', readTime],
      ['loadedmetadata', onLoadedMetadata],
      ['durationchange', readDuration],
      ['volumechange', readVolume],
      ['ended', onEndedEvent],
      ['error', onErrorEvent],
    ]
    listeners.forEach(([name, listener]) => element.addEventListener(name, listener))
    if (element.readyState >= HTMLMediaElement.HAVE_METADATA) {
      readDuration()
      readTime()
    }
    readVolume()
    if (!element.paused) {
      onPlay()
    }
    return () => listeners.forEach(([name, listener]) => element.removeEventListener(name, listener))
  }, [takeResume, miniKey])

  useWatchProgress(videoRef, mediaId, resource)

  useEffect(() => {
    const element = videoRef.current
    if (element && tracks) {
      syncSubtitleTracks(element, subtitleSources(mediaKind, mediaId, tracks, t), subtitle)
    }
  }, [tracks, subtitle, mediaKind, mediaId, t])

  // A subtitle was saved and the tracks were read again: the new one shows at once.
  useEffect(() => {
    const known = knownSubtitles.current
    if (!known || !tracks) {
      return
    }
    const added = tracks.subtitles.find((track) => !known.has(track.id))
    if (added) {
      knownSubtitles.current = null
      setSubtitle(added.id)
    }
  }, [tracks])

  const subtitleSaved = () => {
    knownSubtitles.current = new Set(tracks?.subtitles.map((track) => track.id) ?? [])
    reloadTracks()
  }

  /** Another audio track: the file of that track, from the same second. */
  const changeAudio = (index: number) => {
    const element = videoRef.current
    if (!element || index === audio) {
      return
    }
    switching.current = { time: element.currentTime, playing: !element.paused }
    // The new file would start by itself: the resume in onLoadedMetadata decides whether it plays.
    element.autoplay = false
    element.src = fileUrl(mediaKind, mediaId, index)
    setAudio(index)
  }

  const baseClass = isShort ? 'local-player-frame local-player-frame--short local-player' : 'local-player-frame local-player'
  const className = onSwipeDown ? `${baseClass} local-player--swipeable` : baseClass
  const controlsHidden = playing && !controlsVisible && !menuOpen
  const levelGestures = fullscreen && landscape

  // A hidden bar must not keep the focus: a key would still move the progress bar.
  useEffect(() => {
    const active = document.activeElement
    if (controlsHidden && active instanceof HTMLElement && controlsRef.current?.contains(active)) {
      active.blur()
    }
  }, [controlsHidden])

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(document.fullscreenElement === frameRef.current)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    const orientation = window.matchMedia('(orientation: landscape)')
    const onOrientationChange = () => setLandscape(orientation.matches)
    orientation.addEventListener('change', onOrientationChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      orientation.removeEventListener('change', onOrientationChange)
      if (dragFrame.current !== undefined) {
        window.cancelAnimationFrame(dragFrame.current)
      }
    }
  }, [])

  const applyDrag = () => {
    dragFrame.current = undefined
    const frame = frameRef.current
    if (!frame) {
      return
    }
    const offset = dragOffset.current
    if (offset > 0) {
      const path = shrinkPath.current
      frame.style.transition = 'none'
      frame.style.zIndex = '55'
      frame.classList.add('local-player--dragging')
      frame.style.transform = path
        ? shrinkTransform(path, shrinkProgress(path, offset))
        : `translateY(${Math.min(offset, MAX_DRAG_PX)}px)`
      if (path) {
        dimBackdrop(shrinkProgress(path, offset))
      }
    } else {
      resetDrag()
    }
  }

  const moveFrame = (offset: number) => {
    dragOffset.current = offset
    if (dragFrame.current === undefined) {
      dragFrame.current = window.requestAnimationFrame(applyDrag)
    }
  }

  const resetDrag = () => {
    if (dragFrame.current !== undefined) {
      window.cancelAnimationFrame(dragFrame.current)
      dragFrame.current = undefined
    }
    dragOffset.current = 0
    const frame = frameRef.current
    if (frame) {
      frame.style.transition = ''
      frame.style.transform = ''
      frame.style.zIndex = ''
      frame.style.willChange = ''
      frame.classList.remove('local-player--dragging')
    }
    revealBackdrop()
  }

  const showControls = () => {
    setControlsVisible(true)
    hideTimer.start(() => {
      if (!scrubbing.current) {
        setControlsVisible(false)
      }
    }, HIDE_CONTROLS_MS)
  }

  /** The finger leaves the progress bar: the bar stays up for the usual time after it. */
  const endScrub = () => {
    scrubbing.current = false
    showControls()
  }

  const hideControls = () => {
    hideTimer.clear()
    setControlsVisible(false)
  }

  const showControlsForMouse = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') {
      showControls()
    }
  }

  const togglePlay = () => {
    const element = videoRef.current
    if (!element) {
      return
    }
    showControls()
    if (element.paused) {
      element.play().catch(() => undefined)
    } else {
      element.pause()
    }
  }

  /** Centre icon of a Short for a moment. */
  const showShortFeedback = (kind: ShortFeedback['kind']) => {
    setShortFeedback({ kind, id: Date.now() })
    shortFeedbackTimer.start(() => setShortFeedback(null), SHORT_FEEDBACK_MS)
  }

  /**
   * A tap on a Short plays or pauses it, and a double tap likes it. The single tap waits the
   * double-tap time, in case a second tap follows, so the double tap does not pause the video.
   */
  const tapShort = () => {
    if (shortTap.pending()) {
      shortTap.clear()
      onDoubleTap?.()
      showShortFeedback(liked ? 'unlike' : 'like')
      return
    }
    shortTap.start(() => {
      const element = videoRef.current
      const pausing = element !== null && !element.paused
      togglePlay()
      showShortFeedback(pausing ? 'pause' : 'play')
    }, DOUBLE_TAP_MS)
  }

  const seek = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = seconds
    }
  }

  const changeVolume = (value: number) => {
    if (videoRef.current) {
      videoRef.current.volume = value
      videoRef.current.muted = value === 0
    }
  }

  const toggleMute = () => {
    const element = videoRef.current
    if (!element) {
      return
    }
    if (element.muted) {
      if (element.volume === 0) {
        element.volume = 0.5
      }
      element.muted = false
    } else {
      element.muted = true
    }
  }


  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      screen.orientation?.unlock?.()
      document.exitFullscreen().catch(() => undefined)
    } else if (frameRef.current?.requestFullscreen) {
      frameRef.current
        .requestFullscreen()
        .then(() => {
          if (!isShort) {
            return screen.orientation?.lock?.('landscape')
          }
        })
        .catch(() => undefined)
    } else {
      const element = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
      element?.webkitEnterFullscreen?.()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) {
      return
    }
    // The keys of a dropdown's list (the language of the subtitle search) move in the list.
    if (event.target instanceof HTMLElement && event.target.closest('[role="listbox"]')) {
      return
    }
    const element = videoRef.current
    if (!element) {
      return
    }
    switch (event.key) {
      case ' ':
      case 'k':
        togglePlay()
        break
      case 'ArrowLeft':
        seek(Math.max(0, element.currentTime - SEEK_STEP))
        break
      case 'ArrowRight':
        seek(Math.min(duration, element.currentTime + SEEK_STEP))
        break
      case 'm':
        toggleMute()
        break
      case 'f':
        toggleFullscreen()
        break
      default:
        return
    }
    event.preventDefault()
  }

  const setFlash = (next: Flash | null) => {
    flashTimer.clear()
    setFlashState(next)
  }

  const flashBriefly = (next: Flash) => {
    setFlash(next)
    flashTimer.start(() => setFlashState(null), FLASH_MS)
  }

  const showLevelBriefly = () => {
    levelTimer.start(() => setLevel(null), LEVEL_MS)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    touchInput.current = event.pointerType === 'touch'
    if (!touchInput.current || flying.current) {
      return
    }
    pressStart.current = { x: event.clientX, y: event.clientY }
    pressing.current = true
    if (levelGestures && frameRef.current) {
      const rect = frameRef.current.getBoundingClientRect()
      const onLeft = event.clientX - rect.left < rect.width / 2
      levelTimer.clear()
      setLevel(null)
      sideDrag.current = onLeft
        ? { kind: 'brightness', startX: event.clientX, startY: event.clientY, startValue: brightness, axis: 'undecided' }
        : { kind: 'volume', startX: event.clientX, startY: event.clientY, startValue: muted ? 0 : volume, axis: 'undecided' }
    }
    const frame = frameRef.current
    shrinkPath.current = null
    if (frame && onSwipeDown) {
      frame.style.willChange = 'transform'
      if (canMinimizeByDrag()) {
        const path = { start: frame.getBoundingClientRect(), target: miniPlayerRect() }
        shrinkPath.current = path.target.bottom - path.start.bottom > MIN_TRAVEL_PX ? path : null
      }
    }
    pressTimer.start(() => {
      boosting.current = true
      if (videoRef.current) {
        videoRef.current.playbackRate = HOLD_RATE
      }
      setFlash({ side: 'center', kind: 'speed' })
    }, LONG_PRESS_MS)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!touchInput.current || !pressing.current || boosting.current) {
      return
    }
    const dx = event.clientX - pressStart.current.x
    const dy = event.clientY - pressStart.current.y
    if (Math.hypot(dx, dy) > TAP_SLOP_PX) {
      pressTimer.clear()
    }
    const levelDrag = sideDrag.current
    if (levelDrag) {
      if (levelDrag.axis === 'none') {
        return
      }
      if (levelDrag.axis === 'undecided') {
        if (Math.hypot(dx, dy) <= TAP_SLOP_PX) {
          return
        }
        if (!(Math.abs(dy) > Math.abs(dx) * 1.5)) {
          levelDrag.axis = 'none'
          return
        }
        levelDrag.axis = 'level'
      }
      const height = frameRef.current?.getBoundingClientRect().height ?? 1
      const change = (levelDrag.startY - event.clientY) / (height * LEVEL_DRAG_FRACTION)
      if (levelDrag.kind === 'brightness') {
        const next = clamp(levelDrag.startValue + change * (BRIGHTNESS_MAX - BRIGHTNESS_MIN), BRIGHTNESS_MIN, BRIGHTNESS_MAX)
        setBrightness(next)
        setLevel({ kind: 'brightness', percent: Math.round(next * 100) })
      } else {
        const next = clamp(levelDrag.startValue + change, 0, 1)
        changeVolume(next)
        setLevel({ kind: 'volume', percent: Math.round(next * 100) })
      }
      return
    }
    if (!onSwipeDown) {
      return
    }
    moveFrame(dy > 0 && dy > Math.abs(dx) * 1.5 ? Math.min(dy, MAX_DRAG_PX) : 0)
  }

  const endPress = () => {
    pressing.current = false
    sideDrag.current = null
    pressTimer.clear()
    if (boosting.current) {
      boosting.current = false
      if (videoRef.current) {
        videoRef.current.playbackRate = 1
      }
      setFlash(null)
    }
  }

  const flyToMiniPlayer = (frame: HTMLDivElement, element: HTMLVideoElement, path: ShrinkPath, offset: number) => {
    flying.current = true
    if (dragFrame.current !== undefined) {
      window.cancelAnimationFrame(dragFrame.current)
      dragFrame.current = undefined
    }
    const progress = shrinkProgress(path, offset)
    frame.style.transform = shrinkTransform(path, progress)
    parkVideo(element, false)
    frame.style.visibility = 'hidden'

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = MIN_FLY_MS + (FLY_MS - MIN_FLY_MS) * (1 - progress)
    const landing = reduceMotion ? Promise.resolve() : flyParked(path.target, duration, FLY_EASING)
    coverBackdrop(reduceMotion ? 0 : Math.min(duration, COVER_MS))
    if (onSwipeDown?.(element.currentTime, element, landing)) {
      return
    }
    clearParking()
    slotRef.current?.appendChild(element)
    frame.style.visibility = ''
    flying.current = false
    resetDrag()
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!touchInput.current || flying.current) {
      return
    }
    const wasHold = boosting.current
    const levelDrag = sideDrag.current
    endPress()
    if (levelDrag?.axis === 'level') {
      showLevelBriefly()
      return
    }
    const element = videoRef.current
    const frame = frameRef.current
    const dx = event.clientX - pressStart.current.x
    const dy = event.clientY - pressStart.current.y
    if (!levelGestures && onSwipeDown && element && frame && dy > SWIPE_DOWN_PX && dy > Math.abs(dx) * 1.5) {
      const path = shrinkPath.current
      if (path) {
        flyToMiniPlayer(frame, element, path, dy)
        return
      }
      if (onSwipeDown(element.currentTime, element, Promise.resolve())) {
        return
      }
    }
    resetDrag()
    const moved = Math.hypot(dx, dy)
    if (wasHold || moved > TAP_SLOP_PX || !element || !frame) {
      return
    }

    if (isShort) {
      tapShort()
      return
    }

    if (Date.now() - lastTapTime.current < DOUBLE_TAP_MS) {
      lastTapTime.current = 0
      const rect = frame.getBoundingClientRect()
      const side = event.clientX - rect.left > rect.width / 2 ? 'right' : 'left'
      const previous = flash?.kind === 'seek' && flash.side === side ? Math.abs(flash.seconds) : 0
      const total = previous + DOUBLE_TAP_SEEK
      const target = element.currentTime + (side === 'right' ? total : -total)
      seek(Math.min(Math.max(0, target), duration || target))
      flashBriefly({ side, kind: 'seek', seconds: side === 'right' ? total : -total })
    } else {
      lastTapTime.current = Date.now()
      if (controlsVisible) {
        hideControls()
      } else {
        showControls()
        // The browser's click for this tap comes after the bar has appeared under the finger, and
        // would land on the progress bar and seek. For a moment the bar takes no pointer instead.
        setTapGuard(true)
        tapGuardTimer.start(() => setTapGuard(false), TAP_GUARD_MS)
      }
    }
  }

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const progress = duration > 0 ? (current / duration) * 100 : 0

  return (
    <div
      ref={frameRef}
      className={className}
      style={{ '--player-brightness': brightness } as CSSProperties}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerMove={showControlsForMouse}
      onPointerDown={showControlsForMouse}
    >
      {/* Holds the <video>, which is added from code (see above). The touches on the video reach
          this box, so the gestures are handled here. */}
      <div
        ref={slotRef}
        className="local-player__slot"
        role="presentation"
        onClick={() => {
          // Touch taps are handled by the pointer events, so the click that follows does nothing.
          if (!touchInput.current) {
            if (isShort) {
              tapShort()
            } else {
              togglePlay()
            }
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          endPress()
          resetDrag()
        }}
        onContextMenu={(event) => {
          // A long press on a touch screen would open the browser menu over the video.
          if (touchInput.current) {
            event.preventDefault()
          }
        }}
      />

          <LocalPlayerOverlays flash={flash} level={level} shortFeedback={shortFeedback} volumeIcon={VolumeIcon} />

      {remote && !isShort && <PlayerInfo video={remote} visible={started && !controlsHidden} />}

      {/* Shorts have no control bar: they are paused with a tap and moved with the gestures. */}
      {!isShort && (
        <LocalPlayerControls
          controlsRef={controlsRef}
          hidden={controlsHidden}
          guarded={tapGuard}
          playing={playing}
          muted={muted}
          volume={volume}
          current={current}
          duration={duration}
          progress={progress}
          fullscreen={fullscreen}
          landscape={landscape}
          remote={remote}
          actions={actions}
          tracks={tracks}
          audio={audio}
          subtitle={subtitle}
          volumeIcon={VolumeIcon}
          onSeek={seek}
          onVolume={changeVolume}
          onToggleMute={toggleMute}
          onTogglePlay={togglePlay}
          onToggleFullscreen={toggleFullscreen}
          onScrubStart={() => {
            scrubbing.current = true
            showControls()
          }}
          onScrubEnd={endScrub}
          onAudio={changeAudio}
          onSubtitle={setSubtitle}
          subtitleTarget={subtitleTarget}
          onSubtitleSaved={subtitleSaved}
          onMenuOpen={setMenuOpen}
        />
      )}

      {/* The only control a Short keeps: its progress, along the bottom edge of the video. */}
      {isShort && (
        <input
          type="range"
          className="local-player__range local-player__progress local-player__short-progress"
          style={rangeStyle(progress)}
          min={0}
          max={duration || 0}
          step={0.1}
          value={current}
          aria-label={t('player.seek')}
          onChange={(event) => seek(Number(event.target.value))}
        />
      )}

      {/* The end screen, last in the frame so it is on top. Everything else is hidden while it is up (LocalPlayer.css). */}
    </div>
  )
}

export default LocalPlayer