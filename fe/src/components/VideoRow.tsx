import { Film } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'

import { thumbnailUrl } from '../utils/cacheUrl'
import Checkbox from './Checkbox'
import Thumbnail from './Thumbnail'
import './VideoRow.css'

interface VideoRowProps {
  /** YouTube id, which gives the thumbnail. */
  videoId: string
  /** Thumbnail to show instead of the YouTube one, such as the one of a local video. `null` shows the placeholder. */
  thumbnailSrc?: string | null
  title: string
  /** `short` gives a vertical thumbnail, so a Short is not cut to a landscape box. */
  format?: 'video' | 'short'
  /** Line under the title: badges, duration, channel, date. */
  meta?: ReactNode
  /** Box before the thumbnail. The row's click toggles it: the box itself does not handle clicks. */
  selection?: { checked: boolean; disabled?: boolean; label: string }
  /** After the text, for example buttons. */
  trailing?: ReactNode
  /** Below the text, for example a progress bar. */
  children?: ReactNode
  /** Marks the row as chosen. */
  selected?: boolean
  /** Shows the row faded, for an item the user cannot act on. */
  dimmed?: boolean
  /** Click anywhere on the row, for example to select it. */
  onClick?: (event: MouseEvent<HTMLLIElement>) => void
}

/** A video in a list: its thumbnail, title and metadata, with optional controls on either side. */
function VideoRow({
  videoId,
  thumbnailSrc,
  title,
  format = 'video',
  meta,
  selection,
  trailing,
  children,
  selected = false,
  dimmed = false,
  onClick,
}: VideoRowProps) {
  const isShort = format === 'short'

  // A click on a button in the row's actions is not a click on the row: it must not toggle it too.
  const handleClick = onClick
    ? (event: MouseEvent<HTMLLIElement>) => {
        const target = event.target as Element
        if (!target.closest('.video-row__actions')) {
          onClick(event)
        }
      }
    : undefined

  return (
    <li
      className={[
        'video-row',
        isShort && 'video-row--short',
        selected && 'video-row--selected',
        dimmed && 'video-row--dimmed',
        onClick && 'video-row--clickable',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={handleClick}
    >
      {selection && (
        <Checkbox
          checked={selection.checked}
          disabled={selection.disabled}
          label={selection.label}
          // The click bubbles to the row, which toggles it; toggling here too would undo it.
          onChange={() => undefined}
        />
      )}
      {/* The slot keeps the width of a long video's thumbnail, so titles line up; a Short sits centred in it. */}
      <span className="video-row__slot">
        <span className="video-row__thumb">
          {thumbnailSrc === null ? (
            <span className="video-row__thumb-image thumbnail-placeholder">
              <Film size={20} strokeWidth={1.6} aria-hidden="true" />
            </span>
          ) : (
            <Thumbnail
              src={thumbnailSrc ?? (videoId ? thumbnailUrl(videoId) : '')}
              alt=""
              className="video-row__thumb-image"
              placeholder={<Film size={20} strokeWidth={1.6} aria-hidden="true" />}
            />
          )}
        </span>
      </span>
      <span className="video-row__info">
        <span className="video-row__title">{title}</span>
        {meta && <span className="video-row__meta">{meta}</span>}
        {children}
      </span>
      {trailing && <span className="video-row__actions">{trailing}</span>}
    </li>
  )
}

export default VideoRow
