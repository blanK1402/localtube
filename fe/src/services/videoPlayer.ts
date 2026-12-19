import type { MediaTracks, PlayerSource, SubtitleService } from '@blank1402/player-kit'

import { API_BASE, apiFetch, apiSend, ApiError } from './api'
import { getOpenSubtitlesStatus } from './opensubtitles'

/** The file of a downloaded video: its address, a copy per audio track, and its subtitles. */
export function videoFileUrl(id: number, audio = 0): string {
  return `${API_BASE}/videos/${id}/file${audio > 0 ? `?audio=${audio}` : ''}`
}

/** A downloaded video, for the player. */
export function videoSource(id: number): PlayerSource {
  const base = `/videos/${id}`
  return {
    id: `video-${id}`,
    fileUrl: (audio) => videoFileUrl(id, audio),
    loadTracks: () => apiFetch<MediaTracks>(`${base}/tracks`),
    subtitleUrl: (trackId) => `${API_BASE}${base}/subtitles/${trackId}`,
  }
}

/** The OpenSubtitles search of a downloaded video (administrators only). */
export function videoSubtitles(id: number): SubtitleService {
  const base = `/opensubtitles/yt/${id}`
  return {
    configured: () => getOpenSubtitlesStatus().then((status) => status.configured),
    search: (languages) => apiFetch(`${base}/search?${new URLSearchParams({ languages }).toString()}`),
    download: (choice) => apiSend(`${base}/download`, { method: 'POST', body: JSON.stringify(choice) }),
    errorCode: (error) => (error instanceof ApiError ? error.code : null),
  }
}
