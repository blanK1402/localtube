import type { MouseEvent, ReactNode } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import type { Video } from '../types/video'
import Checkbox from './Checkbox'
import VideoCard from './VideoCard'
import './VideoGrid.css'

/** One card of the grid. */
interface GridEntry {
  key: string | number
  video: Video
  /** Makes the card a selection target, and shows its box in the corner. */
  selection?: { checked: boolean; disabled?: boolean; label: string }
  /** In the corner, before the box: such as a size or a state. */
  badge?: ReactNode
  /** Under the card: such as a progress bar or an error. */
  footer?: ReactNode
  /** Thumbnail instead of the YouTube one, such as the one of a local video. */
  thumbnailSrc?: string
}

interface VideoGridProps {
  entries: GridEntry[]
  /** Titles of the two blocks: long videos, then Shorts. None: the blocks have no heading. */
  titles?: { videos: string; shorts: string } | null
  /** Shows the local/downloading/online badge on the cards. */
  showStorage?: boolean
  /** Click on a card that has a selection. `index` is its position in `entries`. */
  onEntryClick?: (index: number, event: MouseEvent<HTMLLIElement>) => void
}

const noop = () => undefined

/**
 * Videos as the app's own cards, in two blocks: long videos, then Shorts, each with its own grid.
 * A card with a selection is chosen by a click anywhere on it: the card's links and buttons do
 * not play or navigate while it is chosen.
 */
function VideoGrid({ entries, titles = null, showStorage = true, onEntryClick }: VideoGridProps) {
  const { language } = usePreferences()
  const numbers = new Intl.NumberFormat(language)
  const indexed = entries.map((entry, index) => ({ entry, index }))
  const groups = [
    { key: 'videos', title: titles?.videos, short: false, items: indexed.filter(({ entry }) => entry.video.format !== 'short') },
    { key: 'shorts', title: titles?.shorts, short: true, items: indexed.filter(({ entry }) => entry.video.format === 'short') },
  ]

  return (
    <>
      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <section key={group.key} className="video-grid__section" aria-label={group.title ?? group.key}>
            {group.title && (
              <h3 className="video-grid__section-title">
                {group.title}
                <span className="video-grid__section-count">{numbers.format(group.items.length)}</span>
              </h3>
            )}
            <ul className={group.short ? 'video-grid video-grid--short' : 'video-grid'}>
              {group.items.map(({ entry, index }) => {
                const { selection, video } = entry
                const clickable = selection !== undefined && onEntryClick !== undefined
                const classes = [
                  'video-grid__item',
                  clickable && 'video-grid__item--clickable',
                  selection?.checked && 'video-grid__item--selected',
                  selection?.disabled && 'video-grid__item--dimmed',
                ]
                return (
                  <li
                    key={entry.key}
                    className={classes.filter(Boolean).join(' ')}
                    // Capture: the card's own buttons and links must not play or navigate; a click only selects.
                    onClickCapture={
                      clickable
                        ? (event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            onEntryClick?.(index, event)
                          }
                        : undefined
                    }
                  >
                    <VideoCard video={video} onPlay={noop} thumbnailSrc={entry.thumbnailSrc} showStorage={showStorage} />
                    {(entry.badge || selection) && (
                      <span className="video-grid__corner">
                        {entry.badge}
                        {selection && (
                          <Checkbox
                            checked={selection.checked}
                            disabled={selection.disabled}
                            label={selection.label}
                            overPicture
                            onChange={noop}
                          />
                        )}
                      </span>
                    )}
                    {entry.footer && <div className="video-grid__footer">{entry.footer}</div>}
                  </li>
                )
              })}
            </ul>
          </section>
        ),
      )}
    </>
  )
}

export default VideoGrid
