import { apiFetch, apiSend, hasErrorCode } from './api'

export const OPENSUBTITLES_SETTINGS_PATH = '/opensubtitles/settings'
const OPENSUBTITLES_STATUS_PATH = '/opensubtitles/status'

/** OpenSubtitles settings in use: the saved values, else the environment's. */
export interface OpenSubtitlesSettings {
  api_key: string | null
  username: string | null
  password: string | null
}

/** Fields to change; a field left out keeps its saved value, and an empty one clears it. */
export interface OpenSubtitlesSettingsChange {
  api_key?: string
  username?: string
  password?: string
}

export function saveOpenSubtitlesSettings(change: OpenSubtitlesSettingsChange): Promise<OpenSubtitlesSettings> {
  return apiSend<OpenSubtitlesSettings>(OPENSUBTITLES_SETTINGS_PATH, {
    method: 'PUT',
    body: JSON.stringify(change),
  })
}

interface OpenSubtitlesStatus {
  configured: boolean
}

export function getOpenSubtitlesStatus(): Promise<OpenSubtitlesStatus> {
  return apiFetch<OpenSubtitlesStatus>(OPENSUBTITLES_STATUS_PATH)
}

/** The video a search or a download is for. */
export interface SubtitleTarget {
  /** Where the video comes from: YouTube (`yt`) or a local folder (`local`). */
  source: 'yt'
  item_id: number
}

/** One subtitle the search found. */
export interface SubtitleResult {
  file_id: number
  language: string
  release: string | null
  file_name: string | null
  downloads: number
  rating: number | null
  hearing_impaired: boolean
  from_trusted: boolean
  machine_translated: boolean
  /** Made for this exact file: the same release. */
  moviehash_match: boolean
}

/** What a download saved. */
interface SubtitleDownload {
  file_name: string
  language: string
  remaining: number | null
  /** False when the subtitle could not be moved to the video's timing; the file is the original. */
  synced: boolean
}

/** The subtitles of a downloaded video in the given languages (comma separated: `es,en`). */
export function searchSubtitles(item: SubtitleTarget, languages: string): Promise<SubtitleResult[]> {
  const params = new URLSearchParams()
  params.set('languages', languages)
  return apiFetch<SubtitleResult[]>(`${libraryPath(item)}/search?${params.toString()}`)
}

/** Saves a subtitle beside the video. Replaces the one of that language when `replace` is set. */
export function downloadSubtitle(
  item: SubtitleTarget,
  body: { file_id: number; language: string; replace?: boolean },
): Promise<SubtitleDownload> {
  return apiSend<SubtitleDownload>(`${libraryPath(item)}/download`, {
    method: 'POST',
    body: JSON.stringify({ replace: false, ...body }),
  })
}

/** Whether an error of `downloadSubtitle` is the "already there" refusal. */
export function isSubtitleExists(error: unknown): boolean {
  return hasErrorCode(error, 'subtitle_exists')
}

function libraryPath(item: SubtitleTarget): string {
  return `/opensubtitles/${item.source}/${item.item_id}`
}
