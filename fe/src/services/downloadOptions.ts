import { apiFetch, apiSend } from './api'

export const DOWNLOAD_OPTIONS_PATH = '/download-options'

/** YouTube download options. */
export interface DownloadOptions {
  /** Browser, optionally with a profile (`chrome:Default`). Null: no cookies. */
  cookies_from_browser: string | null
  /** Quality of a download that does not name one: the highest video height, 144 to 1080. */
  default_quality: number
  /** Downloads that run at the same time. */
  workers: number
  /** Speed of each download in KB/s. 0: no limit. */
  speed_limit: number
}

/** Most downloads that can run at once. */
export const MAX_DOWNLOAD_WORKERS = 8

export function getDownloadOptions(): Promise<DownloadOptions> {
  return apiFetch<DownloadOptions>(DOWNLOAD_OPTIONS_PATH)
}

/** Saves only the fields sent. */
export function saveDownloadOptions(
  change: Partial<Pick<DownloadOptions, 'cookies_from_browser' | 'default_quality' | 'workers' | 'speed_limit'>>,
): Promise<DownloadOptions> {
  return apiSend<DownloadOptions>(DOWNLOAD_OPTIONS_PATH, { method: 'PUT', body: JSON.stringify(change) })
}
