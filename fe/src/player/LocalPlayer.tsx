import { useMemo, useRef } from 'react'
import { Player, shrinkTransform, type SwipeDown } from '@roger1402/player-kit'
import '@roger1402/player-kit/style.css'

import ChannelAvatar from '../components/ChannelAvatar'
import ReactionPill from '../components/ReactionPill'
import SubscribeButton from '../components/SubscribeButton'
import { useUser } from '../context/useUser'
import { useVideoActions } from '../hooks/useVideoActions'
import { useWatchProgress } from '../hooks/useWatchProgress'
import { usePreferences } from '../preferences/usePreferences'
import { videoSource, videoSubtitles } from '../services/videoPlayer'
import { VIDEO_FORMAT, type Video } from '../types/video'
import PlayerInfo from './PlayerInfo'
import { takeShortElement } from './shortPreloader'
import { useMiniPlayerActions, type ReturningVideo } from './useMiniPlayer'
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
import './LocalPlayer.css'

/** Time the video takes to fly to the mini player when it is let go at the start of the drag. */
const FLY_MS = 300
/** How long the page behind takes to be covered while the video flies. */
const COVER_MS = 200
/** The flight of a video let go almost at the mini player. */
const MIN_FLY_MS = 120
const FLY_EASING = 'cubic-bezier(0.2, 0, 0, 1)'
/** A video coming back from the mini player grows into the watch page in this time. */
const GROW_MS = 280
const GROW_EASING = 'cubic-bezier(0.2, 0, 0, 1)'

interface LocalPlayerProps {
  /** A downloaded YouTube video. */
  video: Video
  onEnded: () => void
  /** Called when the file cannot be played, so the caller can show the download card. */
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

/**
 * Plays the file downloaded to this machine with player-kit's player, and adds what is LocalTube's
 * own: the mini player (a video comes back from it and goes to it with a drag), the Shorts fetched
 * ahead, the channel and title over the video, and the channel, subscribe and reactions in the corner.
 */
function LocalPlayer({ video, onEnded, onError, onSwipeDown, loop = false, onDoubleTap, liked, onProgress }: LocalPlayerProps) {
  const { language } = usePreferences()
  const { isAdmin } = useUser()
  const { takeResume, takeReturning } = useMiniPlayerActions()
  const actions = useVideoActions(video)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const returning = useRef<ReturningVideo | null>(null)
  const isShort = video.format === VIDEO_FORMAT.SHORT
  const source = useMemo(() => videoSource(video.id), [video.id])
  // Only administrators may use OpenSubtitles.
  const subtitles = useMemo(() => (isAdmin ? videoSubtitles(video.id) : undefined), [isAdmin, video.id])

  // After the player's own effects, so the <video> is in videoRef.
  useWatchProgress(videoRef, video.id)

  /** The <video> coming back from the mini player, or a Short fetched ahead, which starts at once. */
  const takeElement = () => {
    returning.current = takeReturning(video.video_id)
    if (returning.current) {
      return returning.current.element
    }
    const ahead = isShort ? takeShortElement(video.video_id) : null
    if (ahead) {
      ahead.muted = false
      ahead.currentTime = 0
      void ahead.play().catch(() => undefined)
    }
    return ahead
  }

  /** A video back from the mini player grows from where it was into the frame. */
  const grow = (frame: HTMLDivElement) => {
    const from = returning.current?.from
    if (!from) {
      return
    }
    clearParking()
    window.scrollTo(0, 0)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const path = { start: frame.getBoundingClientRect(), target: from }
    frame.style.zIndex = '55'
    frame.classList.add('local-player--dragging')
    const done = () => {
      frame.style.zIndex = ''
      frame.classList.remove('local-player--dragging')
    }
    frame
      .animate([{ transform: shrinkTransform(path, 1) }, { transform: 'none' }], { duration: GROW_MS, easing: GROW_EASING })
      .finished.then(done, done)
  }

  /** Dragged down: the video shrinks into the mini player and flies there when it is let go. */
  const swipeDown: SwipeDown | undefined = onSwipeDown
    ? {
        target: () => (canMinimizeByDrag() ? miniPlayerRect() : null),
        onShrink: dimBackdrop,
        onCancel: () => revealBackdrop(),
        onRelease: ({ element, frame, time, path, progress }) => {
          if (!path) {
            return onSwipeDown(time, element, Promise.resolve())
          }
          parkVideo(element, false)
          frame.style.visibility = 'hidden'
          const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          const duration = MIN_FLY_MS + (FLY_MS - MIN_FLY_MS) * (1 - progress)
          const landing = reduceMotion ? Promise.resolve() : flyParked(path.target, duration, FLY_EASING)
          coverBackdrop(reduceMotion ? 0 : Math.min(duration, COVER_MS))
          if (onSwipeDown(time, element, landing)) {
            return true
          }
          clearParking()
          return false
        },
      }
    : undefined

  return (
    <Player
      source={source}
      language={language}
      tracks={video.download_status === 'ready'}
      subtitles={subtitles}
      onEnded={onEnded}
      onError={onError}
      onProgress={onProgress}
      loop={loop}
      variant={isShort ? 'short' : 'full'}
      onDoubleTap={onDoubleTap}
      liked={liked}
      videoRef={videoRef}
      takeElement={takeElement}
      onMounted={grow}
      startAt={() => takeResume(video.video_id)}
      overlay={({ visible }) => <PlayerInfo video={video} visible={visible} />}
      corner={({ fullscreen, landscape }) => (
        <>
          {video.channel_id && (
            <span className="local-player__channel">
              <ChannelAvatar channelId={video.channel_id} name={video.channel_title ?? ''} size={40} />
            </span>
          )}
          {actions.canSubscribe && (
            <SubscribeButton
              className="local-player__subscribe"
              subscribed={actions.subscribed}
              onToggle={actions.toggleSubscribe}
            />
          )}
          {/* Like and dislike join them only in full screen turned sideways. */}
          {fullscreen && landscape && (
            <ReactionPill
              className="local-player__reactions"
              liked={actions.liked}
              disliked={actions.disliked}
              likeCount={video.like_count}
              onLike={actions.toggleLike}
              onDislike={actions.toggleDislike}
            />
          )}
        </>
      )}
      swipeDown={swipeDown}
    />
  )
}

export default LocalPlayer
