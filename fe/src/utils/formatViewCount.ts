import type { Language, MessageKey } from '../i18n'
import { formatCompactNumber } from './formatCompactNumber'

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string

/** Formats a number of views the way YouTube does, in the app's language: `1,2 mil vistas` or `1.2K views`. */
export function formatViewCount(
  views: number | null | undefined,
  language: Language,
  t: Translate,
): string {
  if (views === null || views === undefined || views <= 0) {
    return t('video.noViews')
  }

  return t('video.views', { count: formatCompactNumber(views, language) })
}
