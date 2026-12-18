import type { Language } from '../i18n'

/** Compact number as YouTube shows counts: `24K`, `1.2M`. */
export function formatCompactNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}
