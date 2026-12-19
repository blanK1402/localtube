import { apiFetch, apiSend } from './api'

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

/** Whether the server has an OpenSubtitles key and account. */
export function getOpenSubtitlesStatus(): Promise<OpenSubtitlesStatus> {
  return apiFetch<OpenSubtitlesStatus>(OPENSUBTITLES_STATUS_PATH)
}
