import type { MessageKey } from '../i18n'

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string

// These rules repeat the ones of the API (`downloader.py`, `sync_service.py`, `download_options.py`),
// so a mistake is told before the request. The API still checks everything.

const YOUTUBE_VIDEO = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)[A-Za-z0-9_-]{11}/

/** The reason a text is not the address of a YouTube video, or null when it is. */
export function youtubeVideoUrlError(value: string, t: Translate): string | null {
  return YOUTUBE_VIDEO.test(value.trim()) ? null : t('validation.youtubeUrl')
}

const CHANNEL_ID = /^UC[\w-]{22}$/
const CHANNEL_URL = /youtube\.com\/channel\/UC[\w-]{22}/
const CHANNEL_HANDLE = /(?:^|youtube\.com\/)@[^/?#\s]+/

/** The references of the list that name no channel: an id, a `/channel/` address or an `@name`. */
export function invalidChannelReferences(references: string[]): string[] {
  return references.filter(
    (reference) => !CHANNEL_ID.test(reference) && !CHANNEL_URL.test(reference) && !CHANNEL_HANDLE.test(reference),
  )
}

/** Browsers whose cookies the downloads can use. */
export const COOKIE_BROWSERS = ['brave', 'chrome', 'chromium', 'edge', 'firefox', 'opera', 'safari', 'vivaldi', 'whale']
const PROFILE_MAX = 64

/** The reason a browser setting is not valid (`edge`, `chrome:Default`), or null. Empty is valid: it clears the setting. */
export function cookiesBrowserError(value: string, t: Translate): string | null {
  const text = value.trim()
  if (!text) {
    return null
  }
  const [browser, ...rest] = text.split(':')
  if (!COOKIE_BROWSERS.includes(browser.trim().toLowerCase())) {
    return t('validation.cookiesBrowser', { browsers: COOKIE_BROWSERS.join(', ') })
  }
  const profile = rest.join(':').trim()
  if (profile && (/\s/.test(profile) || profile.length > PROFILE_MAX)) {
    return t('validation.cookiesProfile')
  }
  return null
}
