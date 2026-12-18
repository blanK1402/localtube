import type { Video, VideoFormat } from '../types/video'
import { API_BASE, apiFetch } from './api'

/** `queued` waits for a free slot; `paused` keeps its partial file to continue later. */
export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'ready' | 'failed' | 'deleted'

export interface DownloadRequest {
  url: string
  /** Highest video height to download, up to 1080. */
  quality: number
  audio_only: boolean
}

/** Videos per request when listing downloads: the largest page the API accepts. */
const PAGE_SIZE = 500

/** Lists the videos that have a download, newest first. */
export async function listDownloads(): Promise<Video[]> {
  const videos: Video[] = []
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const page = await apiFetch<Video[]>(
      `/videos?status=downloaded&limit=${PAGE_SIZE}&skip=${skip}`,
    )
    videos.push(...page)
    if (page.length < PAGE_SIZE) {
      return videos
    }
  }
}

/** Progress of a download that is running. */
export interface DownloadProgress {
  /** Id of the video in the database, the same as `Video.id`. */
  id: number
  downloaded_bytes: number | null
  total_bytes: number | null
  /** Bytes per second. */
  speed: number | null
  /** Seconds left. */
  eta: number | null
}

/** Progress of every download that is running now. */
export function fetchProgress(): Promise<DownloadProgress[]> {
  return apiFetch<DownloadProgress[]>('/downloads/progress')
}

/** What is known about the video at `url` before it is downloaded. */
export interface DownloadCheck {
  /** Heights that can be downloaded for the video. */
  qualities: number[]
  /** Status of the video when it is already stored or queued; null when it is not. */
  download_status: DownloadStatus | null
}

/** Checks still under way, by url. A card that mounts twice (or two pickers for one video) shares one request. */
const checksInFlight = new Map<string, Promise<DownloadCheck>>()

export function checkDownload(url: string): Promise<DownloadCheck> {
  const pending = checksInFlight.get(url)
  if (pending) {
    return pending
  }
  const request = apiFetch<DownloadCheck>(`/downloads/check?url=${encodeURIComponent(url)}`).finally(() => {
    checksInFlight.delete(url)
  })
  checksInFlight.set(url, request)
  return request
}

export function startDownload(request: DownloadRequest): Promise<Video> {
  return apiFetch<Video>('/downloads', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

/** Address of the file downloaded for a video. */
export function downloadFileUrl(id: number): string {
  return `${API_BASE}/videos/${id}/file`
}

/** Pauses a queued or downloading video. */
export function pauseDownload(id: number): Promise<Video> {
  return apiFetch<Video>(`/downloads/${id}/pause`, { method: 'POST' })
}

/** Queues a paused video again; it continues from its partial file. */
export function resumeDownload(id: number): Promise<Video> {
  return apiFetch<Video>(`/downloads/${id}/resume`, { method: 'POST' })
}

/** Queues a failed video again. */
export function retryDownload(id: number): Promise<Video> {
  return apiFetch<Video>(`/downloads/${id}/retry`, { method: 'POST' })
}

interface DownloadCount {
  count: number
}

/** Removes these queued, downloading or paused videos from the queue, and deletes their partial files. */
export function cancelDownloads(ids: number[]): Promise<DownloadCount> {
  return apiFetch<DownloadCount>('/downloads/cancel', { method: 'POST', body: JSON.stringify({ ids }) })
}

/** Takes the selected failed downloads out of the downloads: they become stored videos again. */
export function discardFailedDownloads(ids: number[]): Promise<DownloadCount> {
  return apiFetch<DownloadCount>('/downloads/discard-failed', { method: 'POST', body: JSON.stringify({ ids }) })
}

/** Queues again every failed video. */
export function retryAllDownloads(): Promise<DownloadCount> {
  return apiFetch<DownloadCount>('/downloads/retry-all', { method: 'POST' })
}

/** Which videos of a channel to keep: all of them, only long videos, or only Shorts. */
export type LatestKind = 'all' | VideoFormat

interface LatestDownloadRequest {
  /** Primary keys of the stored channels. */
  channels: number[]
  /** Latest uploads of each channel to look at. */
  limit: number
  kind: LatestKind
  /** Highest video height to download, up to 1080. */
  quality: number
  /** Download only the audio of each video. */
  audio_only: boolean
  /** Audio bitrate in kbps when audio only; null keeps the best. */
  audio_kbps: number | null
  /** Only uploads from the last 1, 3, 5 or 7 days; null keeps every upload. */
  max_age_days: number | null
}

/** What happened with the latest uploads of one channel. */
interface LatestDownloadChannel {
  channel_id: number
  name: string
  queued: number
  error: string | null
}

export interface LatestDownloadResult {
  queued: number
  channels: LatestDownloadChannel[]
}

/** Queues the latest uploads of the given channels. */
export function startLatestDownloads(request: LatestDownloadRequest): Promise<LatestDownloadResult> {
  return apiFetch<LatestDownloadResult>('/downloads/latest', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}
