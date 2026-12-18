import { ThumbsDown, ThumbsUp } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import { formatCompactNumber } from '../utils/formatCompactNumber'
import './ReactionPill.css'

interface ReactionPillProps {
  liked: boolean
  disliked: boolean
  /** Likes of the video, or null when YouTube did not report them. */
  likeCount: number | null
  onLike: () => void
  onDislike: () => void
  /** Extra class, for the place where the pill sits. */
  className?: string
}

/** Like and dislike of a video in one grey pill, the same on every screen. */
function ReactionPill({ liked, disliked, likeCount, onLike, onDislike, className }: ReactionPillProps) {
  const { language, t } = usePreferences()
  const likes = likeCount === null ? null : formatCompactNumber(likeCount, language)
  const classes = ['reaction-pill', className].filter(Boolean).join(' ')

  return (
    <div className={classes}>
      <button type="button" className="reaction-pill__button" aria-pressed={liked} aria-label={t('watch.like')} onClick={onLike}>
        <span className="reaction-pill__icon">
          <ThumbsUp size={20} strokeWidth={2} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />
        </span>
        {/* Keyed by the number, so a new count rolls in again. */}
        {likes !== null && (
          <span key={likes} className="reaction-pill__count">
            {likes}
          </span>
        )}
      </button>
      <span className="reaction-pill__divider" />
      <button
        type="button"
        className="reaction-pill__button reaction-pill__button--dislike"
        aria-pressed={disliked}
        aria-label={t('watch.dislike')}
        onClick={onDislike}
      >
        <span className="reaction-pill__icon">
          <ThumbsDown size={20} strokeWidth={2} fill={disliked ? 'currentColor' : 'none'} aria-hidden="true" />
        </span>
      </button>
    </div>
  )
}

export default ReactionPill
