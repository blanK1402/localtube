import { Maximize, Minimize, Pause, Play, type LucideIcon } from 'lucide-react'
import type { ComponentProps, RefObject } from 'react'

import ChannelAvatar from '../components/ChannelAvatar'
import ReactionPill from '../components/ReactionPill'
import SubscribeButton from '../components/SubscribeButton'
import { useVideoActions } from '../hooks/useVideoActions'
import { usePreferences } from '../preferences/usePreferences'
import type { SubtitleTarget } from '../services/opensubtitles'
import type { Video } from '../types/video'
import { formatDuration } from '../utils/formatDuration'
import TrackMenu from './TrackMenu'
import { rangeStyle } from './localPlayerShared'

type VideoActions = ReturnType<typeof useVideoActions>
type TrackList = ComponentProps<typeof TrackMenu>['tracks']

interface LocalPlayerControlsProps {
  controlsRef: RefObject<HTMLDivElement | null>
  /** Hidden while the video plays and nothing is touched: the bar leaves the focus and the touches. */
  hidden: boolean
  /** Just shown by a tap: takes no pointer for a moment, so the click of that tap does not reach it. */
  guarded: boolean
  playing: boolean
  muted: boolean
  volume: number
  /** Position and length in seconds. */
  current: number
  duration: number
  /** Position as a percentage, for the progress bar. */
  progress: number
  fullscreen: boolean
  landscape: boolean
  /** The YouTube video, or null for a video of a local folder. */
  remote: Video | null
  actions: VideoActions
  tracks: TrackList | null
  audio: number
  subtitle: string | null
  volumeIcon: LucideIcon
  onSeek: (seconds: number) => void
  onVolume: (value: number) => void
  onToggleMute: () => void
  onTogglePlay: () => void
  onToggleFullscreen: () => void
  /** A finger or the mouse is on the progress bar: the bar stays up until it is let go. */
  onScrubStart: () => void
  onScrubEnd: () => void
  onAudio: (index: number) => void
  onSubtitle: (track: string | null) => void
  /** The video, when its subtitles can be looked up online (administrators). */
  subtitleTarget?: SubtitleTarget
  /** A subtitle was saved beside the video. */
  onSubtitleSaved?: () => void
  onMenuOpen: (open: boolean) => void
}

/** The bottom bar of the player: progress, play, volume, time, tracks and full screen; on phones, the channel corner too. */
function LocalPlayerControls({
  controlsRef,
  hidden,
  guarded,
  playing,
  muted,
  volume,
  current,
  duration,
  progress,
  fullscreen,
  landscape,
  remote,
  actions,
  tracks,
  audio,
  subtitle,
  volumeIcon: VolumeIcon,
  onSeek,
  onVolume,
  onToggleMute,
  onTogglePlay,
  onToggleFullscreen,
  onScrubStart,
  onScrubEnd,
  onAudio,
  onSubtitle,
  subtitleTarget,
  onSubtitleSaved,
  onMenuOpen,
}: LocalPlayerControlsProps) {
  const { t } = usePreferences()

  return (
      <div
        ref={controlsRef}
        className={[
          'local-player__controls',
          hidden && 'local-player__controls--hidden',
          guarded && 'local-player__controls--guarded',
        ]
          .filter(Boolean)
          .join(' ')}
        // Hidden, the whole bar is inert: no touch, drag or key reaches its buttons or its progress
        // bar, and it leaves the focus order. The CSS hides it; this keeps it from working too.
        inert={hidden}
      >
        <input
          type="range"
          className="local-player__range local-player__progress"
          style={rangeStyle(progress)}
          min={0}
          max={duration || 0}
          step={0.1}
          value={current}
          aria-label={t('player.seek')}
          onChange={(event) => onSeek(Number(event.target.value))}
          onPointerDown={onScrubStart}
          onPointerUp={onScrubEnd}
          onPointerCancel={onScrubEnd}
        />

        {/* On phones the play button sits centred under the progress bar, as in the reference;
            the CSS places the three groups. */}
        <div className="local-player__row">
          <button
            type="button"
            className="local-player__button"
            aria-label={playing ? t('player.pause') : t('player.play')}
            onClick={onTogglePlay}
          >
            {playing ? <Pause size={22} fill="currentColor" aria-hidden="true" /> : <Play size={22} fill="currentColor" aria-hidden="true" />}
          </button>

          <div className="local-player__start">
            <div className="local-player__volume">
              <button
                type="button"
                className="local-player__button"
                aria-label={muted ? t('player.unmute') : t('player.mute')}
                onClick={onToggleMute}
              >
                <VolumeIcon size={22} aria-hidden="true" />
              </button>
              <input
                type="range"
                className="local-player__range local-player__volume-slider"
                style={rangeStyle((muted ? 0 : volume) * 100)}
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                aria-label={t('player.volume')}
                onChange={(event) => onVolume(Number(event.target.value))}
              />
            </div>

            <span className="local-player__time">
              {formatDuration(current) || '0:00'} / {formatDuration(duration) || '0:00'}
            </span>
          </div>

          <div className="local-player__end">
            {tracks && (
              <TrackMenu
                className="local-player__tracks"
                tracks={tracks}
                audio={audio}
                subtitle={subtitle}
                onAudio={onAudio}
                onSubtitle={onSubtitle}
                subtitleTarget={subtitleTarget}
                onSubtitleSaved={onSubtitleSaved}
                onOpenChange={onMenuOpen}
              />
            )}
            <button
              type="button"
              className="local-player__button"
              aria-label={fullscreen ? t('player.exitFullscreen') : t('player.fullscreen')}
              onClick={onToggleFullscreen}
            >
              {fullscreen ? <Minimize size={22} aria-hidden="true" /> : <Maximize size={22} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Phones only: the channel and subscribe button in the bottom corner. Like and dislike join
            them only in full screen turned sideways; upright or not full screen they stay hidden. */}
        <div className="local-player__corner">
          {remote?.channel_id && (
            <span className="local-player__channel">
              <ChannelAvatar channelId={remote.channel_id} name={remote.channel_title ?? ''} size={40} />
            </span>
          )}
          {actions.canSubscribe && (
            <SubscribeButton
              className="local-player__subscribe"
              subscribed={actions.subscribed}
              onToggle={actions.toggleSubscribe}
            />
          )}
          {remote && fullscreen && landscape && (
            <ReactionPill
              className="local-player__reactions"
              liked={actions.liked}
              disliked={actions.disliked}
              likeCount={remote.like_count}
              onLike={actions.toggleLike}
              onDislike={actions.toggleDislike}
            />
          )}
        </div>
      </div>
  )
}

export default LocalPlayerControls
