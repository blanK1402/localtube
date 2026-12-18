import type { Video, VideoFormat } from '../types/video'

/** The fields a list has for a video. The app's cards need more: the rest of a `Video` stays empty. */
interface CardFields {
  id: number
  video_id: string
  title: string
  format: VideoFormat
  duration?: number | null
  channel_id?: string | null
  channel_title?: string | null
  published_at?: string | null
  view_count?: number | null
  download_status?: Video['download_status']
}

/** A `Video` for the app's cards, from the fields a list has (management). */
export function cardVideo(fields: CardFields): Video {
  return {
    id: fields.id,
    video_id: fields.video_id,
    title: fields.title,
    description: null,
    url: '',
    channel_pk: null,
    channel_id: fields.channel_id ?? null,
    channel_title: fields.channel_title ?? null,
    channel_avatar: null,
    published_at: fields.published_at ?? null,
    duration_seconds: fields.duration ?? null,
    format: fields.format,
    category: null,
    thumbnail_url: null,
    view_count: fields.view_count ?? null,
    like_count: null,
    location: null,
    tags: [],
    download_status: fields.download_status ?? null,
  }
}
