import { ArrowDown } from 'lucide-react'

import './SortControl.css'

export type SortDirection = 'asc' | 'desc'

/** The current order: the field it sorts by and the direction. */
interface SortValue<K extends string> {
  key: K
  direction: SortDirection
}

export interface SortField<K extends string> {
  key: K
  label: string
}

interface SortControlProps<K extends string> {
  value: SortValue<K>
  fields: SortField<K>[]
  onChange: (value: SortValue<K>) => void
  /** Accessible name of the group, e.g. "Ordenar por". */
  label: string
  /** What the active field's arrow says for each direction, for screen readers. */
  directionLabels: Record<SortDirection, string>
}

/**
 * Orders a list the way a table header does: one button per field, and the field being sorted by
 * carries the arrow. Pressing another field sorts by it and keeps the direction; pressing the active
 * field flips the direction. No dropdown, so each choice is one press and the arrow says where it is.
 */
function SortControl<K extends string>({ value, fields, onChange, label, directionLabels }: SortControlProps<K>) {
  return (
    <div className="sort-control" role="group" aria-label={label}>
      {fields.map((field, index) => {
        const active = field.key === value.key
        const classes = ['sort-control__item', active && 'sort-control__item--active', index > 0 && 'sort-control__item--after']
          .filter(Boolean)
          .join(' ')
        return (
          <button
            key={field.key}
            type="button"
            className={classes}
            aria-pressed={active}
            aria-label={active ? `${field.label}, ${directionLabels[value.direction]}` : field.label}
            title={active ? `${field.label}: ${directionLabels[value.direction]}. Pulsa para invertir` : field.label}
            onClick={() =>
              onChange(
                active
                  ? { key: value.key, direction: value.direction === 'asc' ? 'desc' : 'asc' }
                  : { key: field.key, direction: value.direction },
              )
            }
          >
            <span>{field.label}</span>
            {/* Always rendered, hidden on the others, so the button keeps its width when it changes. */}
            <ArrowDown
              className={value.direction === 'asc' ? 'sort-control__arrow sort-control__arrow--asc' : 'sort-control__arrow'}
              size={14}
              strokeWidth={2.4}
              aria-hidden="true"
            />
          </button>
        )
      })}
    </div>
  )
}

export default SortControl
