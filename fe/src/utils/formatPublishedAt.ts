import type { Language } from '../i18n'

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
]

/** Formats a date as the time elapsed since it was published, in the app's language: `3 days ago` or `hace 3 días`. */
export function formatPublishedAt(date: string | null | undefined, language: Language): string {
  if (!date) {
    return ''
  }

  const published = new Date(date)
  if (Number.isNaN(published.getTime())) {
    return ''
  }

  const elapsed = Date.now() - published.getTime()
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })

  for (const [unit, ms] of UNITS) {
    if (elapsed >= ms) {
      return formatter.format(-Math.floor(elapsed / ms), unit)
    }
  }

  return formatter.format(0, 'second')
}
