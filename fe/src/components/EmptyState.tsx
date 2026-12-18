import { SearchX, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import './EmptyState.css'

interface EmptyStateProps {
  icon: LucideIcon
  /** What there is (or is not), in one line. */
  title: string
  /** A hint on what to do next. */
  children?: ReactNode
  /** What brings the list back: clear the search, clear the filters. */
  action?: { label: string; onClick: () => void }
  /** Less room around it, for dialogs and cards. */
  compact?: boolean
}

/** A list with nothing to show: an icon, what happened and, when there is one, the way out. */
function EmptyState({ icon: Icon, title, children, action, compact = false }: EmptyStateProps) {
  return (
    <div className={compact ? 'empty-state empty-state--compact' : 'empty-state'} role="status">
      <Icon size={28} strokeWidth={1.75} aria-hidden="true" className="empty-state__icon" />
      <p className="empty-state__title">{title}</p>
      {children && <p className="empty-state__text">{children}</p>}
      {action && (
        <Button onClick={action.onClick} className="empty-state__action">
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** The empty state of a search or a filter: it names what was searched, and clears it. */
export function NoResults({
  query,
  hint,
  onClear,
  clearLabel,
  compact,
}: {
  query?: string
  /** Replaces the usual hint. */
  hint?: string
  onClear?: () => void
  clearLabel?: string
  compact?: boolean
}) {
  const { t } = usePreferences()
  const text = query?.trim()
  return (
    <EmptyState
      icon={SearchX}
      title={text ? t('empty.noResultsFor', { query: text }) : t('empty.noResults')}
      action={onClear ? { label: clearLabel ?? t('empty.clearSearch'), onClick: onClear } : undefined}
      compact={compact}
    >
      {hint ?? t('empty.tryOther')}
    </EmptyState>
  )
}

export default EmptyState
