/** What a list downloads by itself: everything, long videos or Shorts. */
export type AutoKind = 'all' | 'video' | 'short'

/** A download list: a name, the database ids of the channels it presets, and its auto download. */
export interface DownloadList {
  id: number
  name: string
  channel_ids: number[]
  /** The server downloads by itself what the channels upload from `auto_since` on. */
  auto_download: boolean
  auto_kind: AutoKind
  /** Height in pixels; null takes the default quality. */
  auto_quality: number | null
  auto_since: string | null
}

/** One look of the server for new uploads. */
export interface AutoDownloadRun {
  started_at: string
  finished_at: string
  channels: number
  queued: number
  errors: number
  details: { channel_id: number; name: string; queued: number; error: string | null }[]
}

/** The server's watcher of new uploads. */
export interface AutoDownloadStatus {
  interval_minutes: number
  lists: number
  channels: number
  running: boolean
  next_run_at: string | null
  last_run: AutoDownloadRun | null
}
