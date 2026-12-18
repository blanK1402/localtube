import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'

import ChannelAvatar from '../components/ChannelAvatar'
import SubscribeButton from '../components/SubscribeButton'
import { useActiveUser } from '../context/useUser'
import { useVideoActions } from '../hooks/useVideoActions'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import { formatCompactNumber } from '../utils/formatCompactNumber'
import VideoPlayer from './VideoPlayer'
import { releaseShortsExcept, startLadder, type Ladder } from './shortPreloader'
import { aroundShort, nextShort, prepareShorts, previousShort, type AroundShort } from './shortsSequence'
import './ShortsPlayer.css'

type Direction = 'next' | 'previous'

/** A move in progress: the Short that comes in, while the one on screen goes away. */
interface Moving {
  direction: Direction
  target: Video
}

/** How long the carousel turns between two Shorts. */
const SLIDE_MS = 380
/** How long a release that does not turn the carousel takes to bring it back. */
const SNAP_MS = 220
const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)'
/** Movement, in pixels, before a touch is taken as a vertical drag or a horizontal one. */
const AXIS_SLOP_PX = 8
/** Share of the finger's travel that moves the carousel past the last Short, a slight give. */
const EDGE_GIVE = 0.3

/** A touch in progress on the carousel. */
interface Drag {
  x: number
  y: number
  axis: 'undecided' | 'vertical' | 'horizontal'
  /** How far the carousel follows the finger now, in pixels. */
  offset: number
}

/** Smallest vertical wheel movement that moves to another Short. */
const WHEEL_THRESHOLD = 40
/** Time after a move during which the wheel does not move again, so one gesture moves once. */
const WHEEL_COOLDOWN_MS = 700
/** Vertical distance, in pixels, a finger must travel to move to another Short. */
const SWIPE_MIN_PX = 60

/** Why the reader cannot move any further, shown over the video for a moment. */
type Edge = 'start' | 'end' | 'failed'

const EDGE_KEYS: Record<Edge, MessageKey> = {
  start: 'shorts.noPrevious',
  end: 'shorts.noNext',
  failed: 'shorts.loadFailed',
}

/** Shorts repeat instead of ending, so the player's end callback is never needed. */
const NOTHING = () => undefined

interface ShortsPlayerProps {
  video: Video
  /** Plays another video on the watch page. */
  onPlay: (video: Video) => void
}

/**
 * Shorts player. The Shorts form a vertical wheel: the one on screen is in the centre, the one
 * before above it and the one after below. A move turns the wheel: the current Short fades and
 * leaves while it keeps playing, and the next one comes into the centre.
 */
function ShortsPlayer({ video, onPlay }: ShortsPlayerProps) {
  const { language, t } = usePreferences()
  const userId = useActiveUser().id
  const busy = useRef(false)
  const lastMove = useRef(0)
  const [edge, setEdge] = useState<Edge | null>(null)
  const actions = useVideoActions(video)
  const [failedId, setFailedId] = useState<string | null>(null)
  const local = video.download_status === 'ready' && failedId !== video.video_id
  const [, setMoving] = useState<Moving | null>(null)
  const [around, setAround] = useState<AroundShort>({ prev: null, next: null, upcoming: [] })
  const ladder = useRef<Ladder | null>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const aboveRef = useRef<HTMLDivElement>(null)
  const currentRef = useRef<HTMLDivElement>(null)
  const belowRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  /** Brings the carousel back to rest from `fromPx`, when the release does not turn it. */
  const snapBack = useCallback((fromPx: number) => {
    const wheel = wheelRef.current
    if (!wheel) {
      return
    }
    wheel.style.transform = ''
    if (fromPx !== 0) {
      wheel.animate([{ transform: `translateY(${fromPx}px)` }, { transform: 'translateY(0px)' }], {
        duration: SNAP_MS,
        easing: EASE,
      })
    }
  }, [])

  /**
   * Turns the carousel from `fromPx` to the next or previous Short: the wheel moves by one screen,
   * the Short on screen fades and shrinks while it keeps playing, and the one coming in grows to
   * the centre. Resolves when all of it has finished.
   */
  const turn = useCallback((direction: Direction, fromPx: number): Promise<void> => {
    const wheel = wheelRef.current
    const current = currentRef.current
    const incoming = direction === 'next' ? belowRef.current : aboveRef.current
    if (!wheel || !current || !incoming) {
      return Promise.resolve()
    }
    const sign = direction === 'next' ? -1 : 1
    const height = wheel.clientHeight
    const options: KeyframeAnimationOptions = { duration: SLIDE_MS, easing: EASE, fill: 'forwards' }
    const animations = [
      wheel.animate(
        [{ transform: `translateY(${fromPx}px)` }, { transform: `translateY(${sign * height}px)` }],
        options,
      ),
      current.animate(
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(0.84)', opacity: 0 },
        ],
        options,
      ),
      incoming.animate(
        [{ transform: `translateY(${-sign * 100}%)` }, { transform: 'translateY(0)' }],
        options,
      ),
    ]
    return Promise.all(animations.map((animation) => animation.finished)).then(() => undefined)
  }, [])

  /**
   * Moves to the next or previous Short from `fromPx`, where the finger left the carousel (0 for a
   * wheel or a key). The turn ends by switching to the Short that came in.
   */
  const move = useCallback(
    async (direction: Direction, fromPx = 0) => {
      if (busy.current) {
        snapBack(fromPx)
        return
      }
      busy.current = true
      let turning = false
      try {
        const target =
          direction === 'next' ? await nextShort(video, userId) : previousShort(video, userId)
        if (!target) {
          snapBack(fromPx)
          setEdge(direction === 'next' ? 'end' : 'start')
          return
        }
        setMoving({ direction, target })
        turning = true
        await turn(direction, fromPx)
        onPlay(target)
      } catch {
        busy.current = false
        setMoving(null)
        setEdge('failed')
      } finally {
        if (!turning) {
          busy.current = false
        }
      }
    },
    [video, userId, onPlay, turn, snapBack],
  )

  /**
   * A new Short is on screen: the carousel is back at rest, and the move is over. Runs before the
   * paint, so the Short that came in is the centre at once, with no frame of the old one.
   */
  useLayoutEffect(() => {
    wheelRef.current?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
    if (wheelRef.current) {
      wheelRef.current.style.transform = ''
    }
    busy.current = false
    setMoving(null)
  }, [video.video_id])

  /**
   * The Shorts around this one: known at once, then the ones still missing once they are fetched.
   * The ladder fetches ahead in the background, from the position of the Short on screen.
   */
  useEffect(() => {
    let alive = true
    let running: Ladder | null = null
    setAround(aroundShort(video, userId))
    void prepareShorts(video, userId)
      .catch(() => undefined)
      .then(() => {
        if (!alive) {
          return
        }
        const now = aroundShort(video, userId)
        setAround(now)
        releaseShortsExcept(new Set(now.upcoming.map((item) => item.video_id)))
        running = startLadder(now.upcoming)
        ladder.current = running
      })
    return () => {
      alive = false
      running?.stop()
      if (ladder.current === running) {
        ladder.current = null
      }
    }
  }, [video, userId])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault()
        void move('next')
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault()
        void move('previous')
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [move])

  useEffect(() => {
    if (edge === null) {
      return
    }
    const timer = window.setTimeout(() => setEdge(null), 1500)
    return () => window.clearTimeout(timer)
  }, [edge])

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const now = Date.now()
    if (Math.abs(event.deltaY) < WHEEL_THRESHOLD || now - lastMove.current < WHEEL_COOLDOWN_MS) {
      return
    }
    lastMove.current = now
    void move(event.deltaY > 0 ? 'next' : 'previous')
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current =
      event.pointerType === 'touch' && !busy.current
        ? { x: event.clientX, y: event.clientY, axis: 'undecided', offset: 0 }
        : null
  }

  /** The carousel follows the finger up or down; past the last Short it gives only a little. */
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.axis === 'horizontal') {
      return
    }
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (current.axis === 'undecided') {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_SLOP_PX) {
        return
      }
      current.axis = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'horizontal'
      if (current.axis === 'horizontal') {
        return
      }
    }
    const blocked = (dy < 0 && !around.next) || (dy > 0 && !around.prev)
    current.offset = blocked ? dy * EDGE_GIVE : dy
    if (wheelRef.current) {
      wheelRef.current.style.transform = `translateY(${current.offset}px)`
    }
  }

  /** A release turns the carousel when the finger travelled far enough; otherwise it goes back. */
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    drag.current = null
    if (!current || current.axis !== 'vertical') {
      return
    }
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (Math.abs(dy) >= SWIPE_MIN_PX && Math.abs(dy) > Math.abs(dx)) {
      void move(dy < 0 ? 'next' : 'previous', current.offset)
    } else {
      snapBack(current.offset)
    }
  }

  const handlePointerCancel = () => {
    const current = drag.current
    drag.current = null
    if (current?.axis === 'vertical') {
      snapBack(current.offset)
    }
  }

  return (
    <div
      className="shorts-player"
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div ref={wheelRef} className="shorts-player__wheel">
        <div ref={aboveRef} className="shorts-player__slot shorts-player__slot--above" aria-hidden="true" />
        <div ref={currentRef} className="shorts-player__slot shorts-player__slot--current">
          <div key={video.video_id} className="shorts-player__frame">
            {/* A Short repeats until the reader swipes or scrolls to another one. A tap plays or
                pauses it, and a double tap likes it. */}
            <VideoPlayer
              video={video}
              loop
              onEnded={NOTHING}
              onLocalFailed={() => setFailedId(video.video_id)}
              onDoubleTap={actions.toggleLike}
              liked={actions.liked}
              onProgress={(time, duration) => ladder.current?.progress(time, duration)}
            />
            {local && (
              <div className="shorts-player__reactions">
                <button
                  type="button"
                  className="shorts-player__reaction"
                  aria-pressed={actions.liked}
                  aria-label={t('watch.like')}
                  onClick={actions.toggleLike}
                >
                  <ThumbsUp size={28} strokeWidth={2} fill={actions.liked ? 'currentColor' : 'none'} aria-hidden="true" />
                  {video.like_count !== null && (
                    <span className="shorts-player__reaction-count">{formatCompactNumber(video.like_count, language)}</span>
                  )}
                </button>
                <button
                  type="button"
                  className="shorts-player__reaction shorts-player__reaction--dislike"
                  aria-pressed={actions.disliked}
                  aria-label={t('watch.dislike')}
                  onClick={actions.toggleDislike}
                >
                  <ThumbsDown size={28} strokeWidth={2} fill={actions.disliked ? 'currentColor' : 'none'} aria-hidden="true" />
                </button>
              </div>
            )}
            {local && (
              <div className="shorts-player__info">
                <div className="shorts-player__channel">
                  {video.channel_id && (
                    <ChannelAvatar channelId={video.channel_id} name={video.channel_title ?? ''} size={36} />
                  )}
                  {video.channel_title && <span className="shorts-player__channel-name">{video.channel_title}</span>}
                  {actions.canSubscribe && (
                    <SubscribeButton
                      className="shorts-player__subscribe"
                      subscribed={actions.subscribed}
                      onToggle={actions.toggleSubscribe}
                    />
                  )}
                </div>
                <p className="shorts-player__title">{video.title}</p>
              </div>
            )}
          </div>
        </div>
        <div ref={belowRef} className="shorts-player__slot shorts-player__slot--below" aria-hidden="true" />
      </div>
      {edge && (
        <p className="shorts-player__status" role="status">
          {t(EDGE_KEYS[edge])}
        </p>
      )}
    </div>
  )
}

export default ShortsPlayer
