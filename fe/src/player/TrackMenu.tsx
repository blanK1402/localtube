import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Captions, Check, Search } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import { audioLabel, hasChoices, subtitleLabel, type MediaTracks } from '../services/mediaTracks'
import type { SubtitleTarget } from '../services/opensubtitles'
import SubtitleSearchPanel from './SubtitleSearchPanel'
import './TrackMenu.css'

interface TrackMenuProps {
  tracks: MediaTracks
  /** The audio track playing, by its index. */
  audio: number
  /** The subtitle track showing, by its id; null for none. */
  subtitle: string | null
  onAudio: (index: number) => void
  onSubtitle: (id: string | null) => void
  /** The video, when subtitles can be looked up for it (administrators): the menu then offers the search. */
  subtitleTarget?: SubtitleTarget
  /** A subtitle was saved beside the video: the player reads the tracks again. */
  onSubtitleSaved?: () => void
  /** Called when the menu opens or closes, so the player keeps its controls up meanwhile. */
  onOpenChange?: (open: boolean) => void
  /** Class of the wrapper: the parent places the menu with it. */
  className?: string
}

/**
 * A button that opens the audio and subtitle choices of a video. Always shown for a file on this
 * machine, so the feature is visible; with nothing to choose the panel says so.
 */
function TrackMenu({
  tracks,
  audio,
  subtitle,
  onAudio,
  onSubtitle,
  subtitleTarget,
  onSubtitleSaved,
  onOpenChange,
  className,
}: TrackMenuProps) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(false)
  /** The choices of the tracks, or the search for subtitles online. */
  const [view, setView] = useState<'tracks' | 'search'>('tracks')
  const rootRef = useRef<HTMLDivElement>(null)
  const notify = useRef(onOpenChange)

  useEffect(() => {
    notify.current = onOpenChange
  })

  useEffect(() => {
    notify.current?.(open)
    if (!open) {
      setView('tracks')
    }
  }, [open])

  // Closes on a press outside the menu, and on Escape. The list of a dropdown of the panel (the
  // language of the search) is drawn apart from it, so a press there is not a press outside.
  useEffect(() => {
    if (!open) {
      return
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element
      if (!rootRef.current?.contains(target) && !target.closest?.('.select__menu')) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={className ? `track-menu ${className}` : 'track-menu'} data-theme="dark">
      <button
        type="button"
        className="track-menu__button"
        aria-label={t('player.tracks')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Captions size={22} aria-hidden="true" />
      </button>

      {open && (
        <div
          className={view === 'search' ? 'track-menu__panel track-menu__panel--wide' : 'track-menu__panel'}
          role="group"
          aria-label={t('player.tracks')}
        >
          {view === 'search' && subtitleTarget && (
            <SubtitleSearchPanel target={subtitleTarget} onSaved={() => onSubtitleSaved?.()} onBack={() => setView('tracks')} />
          )}
          {view === 'tracks' && !hasChoices(tracks) && <p className="track-menu__empty">{t('player.noTracks')}</p>}
          {view === 'tracks' && tracks.audio.length > 1 && (
            <TrackGroup title={t('player.audio')}>
              {tracks.audio.map((track) => (
                <TrackOption
                  key={track.index}
                  selected={track.index === audio}
                  label={audioLabel(track, t)}
                  onSelect={() => {
                    onAudio(track.index)
                    setOpen(false)
                  }}
                />
              ))}
            </TrackGroup>
          )}

          {view === 'tracks' && tracks.subtitles.length > 0 && (
            <TrackGroup title={t('player.subtitles')}>
              <TrackOption
                selected={subtitle === null}
                label={t('player.subtitlesOff')}
                onSelect={() => {
                  onSubtitle(null)
                  setOpen(false)
                }}
              />
              {tracks.subtitles.map((track, position) => (
                <TrackOption
                  key={track.id}
                  selected={subtitle === track.id}
                  label={subtitleLabel(track, position, t)}
                  onSelect={() => {
                    onSubtitle(track.id)
                    setOpen(false)
                  }}
                />
              ))}
            </TrackGroup>
          )}

          {view === 'tracks' && subtitleTarget && (
            <button type="button" className="track-menu__option track-menu__find" onClick={() => setView('search')}>
              <span className="track-menu__check" aria-hidden="true">
                <Search size={16} />
              </span>
              <span className="track-menu__label">{t('player.findSubtitles')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function TrackGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="track-menu__group">
      <p className="track-menu__title">{title}</p>
      {children}
    </div>
  )
}

function TrackOption({ selected, label, onSelect }: { selected: boolean; label: string; onSelect: () => void }) {
  return (
    <button type="button" className="track-menu__option" aria-pressed={selected} onClick={onSelect}>
      <span className="track-menu__check" aria-hidden="true">
        {selected && <Check size={16} />}
      </span>
      <span className="track-menu__label">{label}</span>
    </button>
  )
}

export default TrackMenu
