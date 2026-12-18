import en from './en.json'
import es from './es.json'

export const messages = { en, es }

export type Language = keyof typeof messages
export type MessageKey = keyof typeof es

export const LANGUAGE_KEY = 'language'

/** The language the user chose, or the browser's: Spanish unless the browser asks for English. */
export function currentLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    if (saved === 'es' || saved === 'en') {
      return saved
    }
  } catch {
    // Storage can be refused: the browser's language is used.
  }
  return (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'es'
}

/** The languages the app is written in, as the language switcher offers them. */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'es', label: 'ES' },
  { value: 'en', label: 'EN' },
]

/**
 * Replaces each `{name}` in a message with the matching value. `{name|one|other}` picks a word by
 * the value: `one` when it is 1, `other` otherwise, as in `{count} {count|episodio|episodios}`.
 */
export function format(template: string, params?: Record<string, string | number>): string {
  if (!params) {
    return template
  }
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (_, key: string, one?: string, other?: string) => {
    const value = params[key]
    if (one !== undefined && other !== undefined) {
      return String(value) === '1' ? one : other
    }
    return String(value ?? `{${key}}`)
  })
}
