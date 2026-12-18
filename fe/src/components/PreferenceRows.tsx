import { useId } from 'react'
import { Moon, Sun } from 'lucide-react'

import { LANGUAGES } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import SegmentedControl from './SegmentedControl'
import './PreferenceRows.css'

/**
 * Theme and language, one per row: the name and a short hint on the left, the control on the
 * right. Used on the settings page and in the account panel, so users can change them too.
 */
function PreferenceRows() {
  const { theme, setTheme, language, setLanguage, t } = usePreferences()
  const themeLabelId = useId()
  const dark = theme === 'dark'

  return (
    <div className="pref-rows">
      <div className="pref-row">
        <div className="pref-row__text">
          <span id={themeLabelId} className="pref-row__label">{t('prefs.theme')}</span>
          <span className="pref-row__hint">{t('prefs.darkModeHint')}</span>
        </div>
        <button
          type="button"
          role="switch"
          className="theme-switch"
          aria-checked={dark}
          aria-labelledby={themeLabelId}
          onClick={() => setTheme(dark ? 'light' : 'dark')}
        >
          <span className="theme-switch__thumb" aria-hidden="true">
            {dark ? <Moon size={18} strokeWidth={2} /> : <Sun size={18} strokeWidth={2} />}
          </span>
        </button>
      </div>

      <div className="pref-row">
        <div className="pref-row__text">
          <span className="pref-row__label">{t('prefs.language')}</span>
          <span className="pref-row__hint">{t('prefs.languageHint')}</span>
        </div>
        <SegmentedControl
          label={t('prefs.language')}
          value={language}
          onChange={setLanguage}
          options={LANGUAGES}
          className="pref-row__segmented"
        />
      </div>
    </div>
  )
}

export default PreferenceRows
