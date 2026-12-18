import { VIDEO_FORMAT, type Video } from '../types/video'

/** Separates the regular videos from the Shorts, keeping the order they came in. */
export function splitVideos(videos: Video[]): { longVideos: Video[]; shortVideos: Video[] } {
  return {
    longVideos: videos.filter((video) => video.format === VIDEO_FORMAT.VIDEO),
    shortVideos: videos.filter((video) => video.format === VIDEO_FORMAT.SHORT),
  }
}
