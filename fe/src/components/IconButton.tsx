import type { ReactNode } from 'react'

import './IconButton.css'

interface IconButtonProps {
  /** Accessible name, also shown as the tooltip. */
  label: string
  /** Paints the hover in the danger color, for deletions. */
  danger?: boolean
  /** `sm` for the compact rows such as the channel list. */
  size?: 'md' | 'sm'
  /** Replaces the icon with a spinner and blocks clicks until the action is confirmed. */
  loading?: boolean
  /** Not available for now, as while another action of the same row runs. */
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

/** Icon-only button: edit, delete, play, close and the rest of the row actions. */
function IconButton({ label, danger = false, size = 'md', loading = false, disabled = false, onClick, children }: IconButtonProps) {
  const classes = ['icon-button', size === 'sm' ? 'icon-button--sm' : '', danger ? 'icon-button--danger' : '', loading ? 'icon-button--loading' : '']
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      title={label}
      aria-busy={loading || undefined}
      disabled={loading || disabled}
      onClick={onClick}
    >
      {loading ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        // The label changes with the action (pause, resume, retry), so the new icon comes in with a short entrance.
        <span key={label} className="icon-swap">
          {children}
        </span>
      )}
    </button>
  )
}

export default IconButton
