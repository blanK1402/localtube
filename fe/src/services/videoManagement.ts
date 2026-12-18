import type { Video } from '../types/video'
import { apiFetch } from './api'

/** How many stored videos there are in each state, and the space the downloaded ones take. */
export interface ManagementSummary {
  total: number
  downloaded: number
  stored: number
  /** Queued, downloading, paused or failed. */
  in_progress: number
  downloaded_bytes: number
  /** Never downloaded: the cleanup deletes them. */
  cleanup_deletable: number
  /** Stored videos with a watch record, i.e. played at least once. */
  watched: number
  unwatched: number
}

export const SUMMARY_PATH = '/video-management/summary'

/** Deletes the file of a downloaded video. Its row stays, marked deleted, so it is never downloaded again. */
export function deleteDownloadedVideo(id: number): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/video-management/downloaded/${id}`, { method: 'DELETE' })
}

export type ManagedStatus = 'all' | 'downloaded' | 'stored' | 'in_progress'
export type ManagedFormat = 'all' | 'video' | 'short'
/** Whether the video has a watch record: `yes` played, `no` never played. */
export type ManagedWatched = 'all' | 'yes' | 'no'
export type ManagedSort = 'title' | 'channel' | 'duration' | 'published'

interface ManagedFilters {
  status: ManagedStatus
  format: ManagedFormat
  watched: ManagedWatched
  q: string
  sort: ManagedSort
  order: 'asc' | 'desc'
}

/** A stored video in the management list. `download_status` is null when it was never downloaded. */
export interface ManagedVideo {
  id: number
  video_id: string
  title: string
  channel_title: string | null
  /** YouTube id of the channel. */
  channel_id: string | null
  view_count: number | null
  format: string | null
  duration: number
  published_at: string | null
  download_status: Video['download_status']
  has_history: boolean
  /** The deletion rules allow deleting it from this list. */
  deletable: boolean
  /** Size in bytes of the downloaded file, or null when there is no file on disk. */
  file_size: number | null
}

export interface ManagedVideoList {
  items: ManagedVideo[]
  total: number
}

interface DeleteSelectedResult {
  deleted_files: number
  deleted_rows: number
  skipped: number
}

export function fetchManagedVideos(filters: ManagedFilters): Promise<ManagedVideoList> {
  const params = new URLSearchParams()
  params.set('status', filters.status)
  params.set('format', filters.format)
  params.set('watched', filters.watched)
  params.set('sort', filters.sort)
  params.set('order', filters.order)
  if (filters.q.trim()) {
    params.set('q', filters.q.trim())
  }
  return apiFetch<ManagedVideoList>(`/video-management/videos?${params.toString()}`)
}

export function deleteSelectedVideos(ids: number[]): Promise<DeleteSelectedResult> {
  return apiFetch<DeleteSelectedResult>('/video-management/delete-selected', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}
