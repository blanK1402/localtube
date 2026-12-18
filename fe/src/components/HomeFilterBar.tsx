import { Download, Library } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import type { SearchMode } from '../types/search'
import { categoryLabel } from '../utils/categoryLabel'
import { Rail, RailItem } from './Rail'
import './HomeFilterBar.css'

interface HomeFilterBarProps {
  /** Where the search looks: the stored videos, or only the downloaded ones. */
  mode: SearchMode
  onModeChange: (mode: SearchMode) => void
  categories: string[]
  category: string | null
  onCategoryChange: (category: string | null) => void
}

/**
 * The filters of the home page on one row of pills. The first one flips where the search looks
 * (stored videos or downloaded ones); the categories follow, and the row slides sideways.
 */
function HomeFilterBar({ mode, onModeChange, categories, category, onCategoryChange }: HomeFilterBarProps) {
  const { t } = usePreferences()
  const offline = mode === 'offline'
  const sourceLabel = offline ? t('search.mode.offline') : t('search.mode.downloaded')
  const SourceIcon = offline ? Library : Download

  const pill = (value: string | null, label: string) => (
    <RailItem key={value ?? 'all'}>
      <button
        type="button"
        className="pill"
        aria-pressed={category === value}
        onClick={() => onCategoryChange(value)}
      >
        {label}
      </button>
    </RailItem>
  )

  return (
    <div className="home-filters">
      <Rail label={t('home.categories')} className="home-filters__rail">
        <RailItem>
          <button
            type="button"
            className="pill pill--source"
            aria-label={`${t('search.mode.label')}: ${sourceLabel}`}
            onClick={() => onModeChange(offline ? 'downloaded' : 'offline')}
          >
            <SourceIcon size={16} strokeWidth={2} aria-hidden="true" />
            {sourceLabel}
          </button>
        </RailItem>
        {categories.length > 0 && pill(null, t('home.all'))}
        {categories.map((name) => pill(name, categoryLabel(name, t)))}
      </Rail>
    </div>
  )
}

export default HomeFilterBar
