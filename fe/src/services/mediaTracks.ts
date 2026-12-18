import type { MessageKey } from '../i18n'
import { API_BASE } from './api'

/** An audio track of a video. `index` is the one the `audio` parameter of its files takes. */
interface AudioTrack {
  index: number
  language: string
  title: string | null
  channels: number | null
}

/** A subtitle track of a video. `id` is the one its subtitles URL takes; the subtitles are WebVTT. */
interface SubtitleTrack {
  id: string
  language: string
  title: string | null
  /** `embedded`: a text track inside the file. `file`: an SRT or VTT file beside it. */
  source: 'embedded' | 'file'
  /** The codec inside the file, or the extension of the file. */
  format: string
}

export interface MediaTracks {
  audio: AudioTrack[]
  subtitles: SubtitleTrack[]
}

/** A downloaded video. */
export type MediaKind = 'video'

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string

/** Whether the menu has anything to choose: more than one audio track, or any subtitles. */
export function hasChoices(tracks: MediaTracks): boolean {
  return tracks.audio.length > 1 || tracks.subtitles.length > 0
}

function basePath(kind: MediaKind, id: number): string {
  return `/${kind}s/${id}`
}

/** The path of the tracks, for the API helper (without the API's address). */
export function tracksPath(kind: MediaKind, id: number): string {
  return `${basePath(kind, id)}/tracks`
}

/** A URL of the API with its query. Zero values are left out: they are the defaults. */
function withQuery(path: string, params: Record<string, number>): string {
  const query = new URLSearchParams()
  for (const name of Object.keys(params)) {
    if (params[name] > 0) {
      query.set(name, String(params[name]))
    }
  }
  const text = query.toString()
  return `${API_BASE}${path}${text ? `?${text}` : ''}`
}

/** The whole file, or its audio track `audio`. */
export function fileUrl(kind: MediaKind, id: number, audio = 0): string {
  return withQuery(`${basePath(kind, id)}/file`, { audio })
}

/** A subtitle track as WebVTT. */
export function subtitleUrl(kind: MediaKind, id: number, trackId: string): string {
  return `${API_BASE}${basePath(kind, id)}/subtitles/${trackId}`
}

/** The language code in capitals, or '' when the file does not say. */
function languageCode(language: string): string {
  return language === 'und' ? '' : language.toUpperCase()
}

function trackName(title: string | null, language: string, number: number, t: Translate): string {
  const code = languageCode(language)
  if (title) {
    return code ? `${title} · ${code}` : title
  }
  return code || t('player.trackNumber', { number })
}

/** What an audio track is called in the menus. */
export function audioLabel(track: AudioTrack, t: Translate): string {
  const name = trackName(track.title, track.language, track.index + 1, t)
  return track.channels !== null && track.channels > 2 ? `${name} · ${track.channels} ch` : name
}

/** What a subtitle track is called in the menus. `position` is its place in the list. */
export function subtitleLabel(track: SubtitleTrack, position: number, t: Translate): string {
  const name = trackName(track.title, track.language, position + 1, t)
  return track.source === 'file' ? `${name} · ${track.format.toUpperCase()}` : name
}
