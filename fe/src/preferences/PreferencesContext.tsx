import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { currentLanguage, format, LANGUAGE_KEY, messages, type Language, type MessageKey } from '../i18n'
import { PreferencesContext, type Theme } from './usePreferences'

const THEME_KEY = 'theme'

function readStored<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const saved = localStorage.getItem(key)
    return allowed.find((value) => value === saved) ?? null
  } catch {
    return null
  }
}

function saveChoice(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private windows can refuse storage: the choice then lasts until the page is closed.
  }
}

/** The theme of the browser or system, when no choice has been saved. */
function systemTheme(): Theme {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null
  return query?.matches ? 'light' : 'dark'
}

/**
 * Keeps the theme and the language. Without a saved choice they follow the browser or system.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(
    () => readStored(THEME_KEY, ['light', 'dark']) ?? systemTheme(),
  )
  const [language, setLanguageState] = useState<Language>(currentLanguage)

  // Only a choice made by the user is saved; until then the values keep following the system.
  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    saveChoice(THEME_KEY, next)
  }, [])
  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next)
    saveChoice(LANGUAGE_KEY, next)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const t = useCallback(
    (key: MessageKey, params?: Record<string, string | number>) => format(messages[language][key], params),
    [language],
  )

  const value = useMemo(
    () => ({ theme, setTheme, language, setLanguage, t }),
    [theme, language, setTheme, setLanguage, t],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}
