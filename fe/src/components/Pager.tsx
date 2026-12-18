import { ChevronLeft, ChevronRight } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import './Pager.css'

interface PagerProps {
  /** The page shown, from 1. */
  page: number
  pages: number
  onChange: (page: number) => void
}

/** Previous and next buttons with the page number. Renders nothing when everything fits on one page. */
function Pager({ page, pages, onChange }: PagerProps) {
  const { t } = usePreferences()
  if (pages <= 1) {
    return null
  }
  return (
    <nav className="pager" aria-label={t('pager.label')}>
      <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} aria-hidden="true" />
        {t('pager.previous')}
      </Button>
      <span className="pager__status">{t('pager.page', { page, pages })}</span>
      <Button disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t('pager.next')}
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  )
}

export default Pager
