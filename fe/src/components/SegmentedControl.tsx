import type { CSSProperties, ReactNode } from 'react'

import './SegmentedControl.css'

interface SegmentedOption<T> {
  value: T
  label: string
  /** A small icon before the label, when the label alone is not enough to tell the options apart. */
  icon?: ReactNode
}

interface SegmentedControlProps<T> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label: string
  /** `switch` is a track with the options in it; `chips` is a row of separate chips. */
  variant?: 'switch' | 'chips'
  /** Shows a thumb that slides under the chosen option. */
  sliding?: boolean
  className?: string
  /** The choice cannot be changed. */
  disabled?: boolean
}

/** Group of options where one is chosen at a time. */
function SegmentedControl<T extends string | null>({
  options,
  value,
  onChange,
  label,
  variant = 'switch',
  sliding = false,
  className,
  disabled = false,
}: SegmentedControlProps<T>) {
  const index = Math.max(
    options.findIndex((option) => option.value === value),
    0,
  )
  const classes = ['segmented', `segmented--${variant}`, sliding ? 'segmented--sliding' : '', className ?? '']
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={classes}
      role="group"
      aria-label={label}
      style={{ '--segment-index': index, '--segment-count': options.length } as CSSProperties}
    >
      {sliding && <span className="segmented__thumb" aria-hidden="true" />}
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className="segmented__option"
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.icon && <span className="segmented__icon" aria-hidden="true">{option.icon}</span>}
          {option.label}
        </button>
      ))}
    </div>
  )
}

export default SegmentedControl
