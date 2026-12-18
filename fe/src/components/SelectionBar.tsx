import type { ReactNode } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import './SelectionBar.css'

interface SelectionBarProps<T> {
  /** The list's select mode (`useSelectMode`). */
  select: { allOf: (ids: T[]) => boolean; toggleAll: (ids: T[]) => void; stop: () => void }
  /** Every item that can be chosen in the list as it is shown: what "All" picks. */
  ids: T[]
  /** How many are chosen. */
  count: number
  /** A bulk action running: the count says how far it has gone instead. */
  progress?: { done: number; total: number } | null
  /** The actions on the chosen items, as buttons. */
  children?: ReactNode
}

/** The bar that floats at the foot of a list in select mode: how many are chosen, all or none, the actions, cancel. */
function SelectionBar<T>({ select, ids, count, progress, children }: SelectionBarProps<T>) {
  const { t } = usePreferences()
  return (
    <>
      {/* Keeps the end of the list clear of the fixed bar. */}
      <div className="selection-bar__spacer" aria-hidden="true" />
      <div className="selection-bar" role="toolbar" aria-label={t('selection.label')}>
        <span className="selection-bar__count" aria-live="polite">
          {progress ? t('selection.progress', { done: progress.done, total: progress.total }) : t('selection.count', { count })}
        </span>
        <Button onClick={() => select.toggleAll(ids)}>{select.allOf(ids) ? t('selection.none') : t('selection.all')}</Button>
        {children}
        <Button onClick={select.stop}>{t('selection.cancel')}</Button>
      </div>
    </>
  )
}

export default SelectionBar
