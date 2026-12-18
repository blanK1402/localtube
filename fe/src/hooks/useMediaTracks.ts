import { tracksPath, type MediaKind, type MediaTracks } from '../services/mediaTracks'
import { useApiResource } from './useApiResource'

/**
 * The audio and subtitle tracks of a video, once the file is on this machine. `tracks` is null while
 * they are not known, or when the API cannot say (then the player shows no menu). `reload` reads
 * them again, after a subtitle was saved beside the video.
 */
export function useMediaTracks(
  kind: MediaKind,
  id: number,
  enabled: boolean,
): { tracks: MediaTracks | null; reload: () => void } {
  const resource = useApiResource<MediaTracks>(enabled ? tracksPath(kind, id) : null)
  return { tracks: resource.data, reload: resource.reload }
}
