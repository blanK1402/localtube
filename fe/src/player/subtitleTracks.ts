import { subtitleLabel, subtitleUrl, type MediaKind, type MediaTracks, type Translate } from '../services/mediaTracks'

/** The attribute that names the subtitle track of a <track> element. */
const TRACK_ATTRIBUTE = 'data-track-id'

/** A subtitle track to offer: its id, the name in the menus, and the WebVTT it is read from. */
interface SubtitleSource {
  id: string
  language: string
  label: string
  url: string
}

/** The subtitle tracks of a video, as sources. */
export function subtitleSources(kind: MediaKind, id: number, tracks: MediaTracks, t: Translate): SubtitleSource[] {
  return tracks.subtitles.map((track, position) => ({
    id: track.id,
    language: track.language,
    label: subtitleLabel(track, position, t),
    url: subtitleUrl(kind, id, track.id),
  }))
}

/**
 * Keeps the <track> elements of a video in step with the subtitle sources, and shows the chosen
 * one (none when `chosen` is null). The elements are children of the video, so they stay when
 * its source changes. A track whose address changed is read again.
 *
 * The browser reads the files from the API's address, so they are asked with CORS: the API
 * allows every origin.
 */
export function syncSubtitleTracks(
  video: HTMLVideoElement,
  sources: SubtitleSource[],
  chosen: string | null,
): void {
  const kept = new Set<string>()
  for (const element of Array.from(video.querySelectorAll('track'))) {
    const id = element.getAttribute(TRACK_ATTRIBUTE) ?? ''
    const source = sources.find((item) => item.id === id)
    if (source && !kept.has(id) && element.getAttribute('src') === source.url) {
      kept.add(id)
    } else {
      element.remove()
    }
  }

  for (const source of sources) {
    if (kept.has(source.id)) {
      continue
    }
    const element = document.createElement('track')
    element.kind = 'subtitles'
    element.setAttribute(TRACK_ATTRIBUTE, source.id)
    element.setAttribute('crossorigin', 'anonymous')
    element.src = source.url
    element.label = source.label
    element.srclang = source.language === 'und' ? '' : source.language
    video.appendChild(element)
  }

  for (const element of Array.from(video.querySelectorAll('track'))) {
    const showing = element.getAttribute(TRACK_ATTRIBUTE) === chosen
    element.track.mode = showing ? 'showing' : 'disabled'
  }
}
