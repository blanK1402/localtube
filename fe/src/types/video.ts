/** Kind of a video. */
export const VIDEO_FORMAT = { VIDEO: 'video', SHORT: 'short' } as const
export type VideoFormat = (typeof VIDEO_FORMAT)[keyof typeof VIDEO_FORMAT]

export interface Video {
  id: number
  video_id: string
  title: string
  description: string | null
  url: string
  /** Null when the channel was removed. */
  channel_pk: number | null
  channel_id: string | null
  channel_title: string | null
  channel_avatar: string | null
  published_at: string | null
  duration_seconds: number | null
  format: VideoFormat
  category: string | null
  thumbnail_url: string | null
  view_count: number | null
  like_count: number | null
  /** Path of the file on disk, when the video was downloaded. */
  location: string | null
  /** Tags the video has on YouTube. */
  tags: string[]
  download_status: 'queued' | 'downloading' | 'paused' | 'ready' | 'failed' | 'deleted' | null
}
