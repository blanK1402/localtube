import type { Language } from '../i18n'

const MEGABYTE = 1024 * 1024
const GIGABYTE = 1024 * MEGABYTE

/** Formats a size in bytes for a download: `12,4 MB` or `1,2 GB`. */
export function formatBytes(bytes: number | null | undefined, language: Language): string {
  if (bytes === null || bytes === undefined || bytes < 0) {
    return ''
  }
  const formatter = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  if (bytes >= GIGABYTE) {
    return `${formatter.format(bytes / GIGABYTE)} GB`
  }
  return `${formatter.format(bytes / MEGABYTE)} MB`
}
