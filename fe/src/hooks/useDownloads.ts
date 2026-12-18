import { useCallback, useEffect, useMemo, useState } from 'react'

import { usePolling } from './usePolling'
import { deleteDownloadedVideo } from '../services/videoManagement'
import {
  fetchProgress,
  listDownloads,
  cancelDownloads,
  discardFailedDownloads,
  pauseDownload,
  retryAllDownloads,
  resumeDownload,
  retryDownload,
  startDownload,
  type DownloadProgress,
  type DownloadRequest,
  type DownloadStatus,
} from '../services/downloads'
import type { Video } from '../types/video'

/** How often the list is refreshed while a download is still running. */
const POLL_MS = 3000

/** Requests of a bulk action sent at the same time. */
const BULK_LIMIT = 4

/**
 * How long an expected status waits for the server to show it before the server's status wins again.
 * Pausing a running download waits for its next progress report, which can take a while.
 */
const EXPECT_MS = 30000

/** What a row is expected to become once its action is stored: a status, or gone from the list. */
type Expected = DownloadStatus | 'removed'

/** The row actions on several downloads, each with the status its rows take at once. */
export type BulkKind = 'pause' | 'resume' | 'retry' | 'delete'

const BULK: Record<BulkKind, { run: (id: number) => Promise<unknown>; expect: Expected }> = {
  pause: { run: pauseDownload, expect: 'paused' },
  resume: { run: resumeDownload, expect: 'queued' },
  retry: { run: retryDownload, expect: 'queued' },
  delete: { run: deleteDownloadedVideo, expect: 'removed' },
}

/** Progress of a bulk action: how many requests have answered, out of how many. */
export interface BulkProgress {
  done: number
  total: number
}

/** Runs `task` on every item, at most `limit` at once. Returns how many failed. */
async function inParallel<T>(items: T[], limit: number, task: (item: T) => Promise<unknown>, onEach: () => void) {
  let failures = 0
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++]
      try {
        await task(item)
      } catch {
        failures += 1
      }
      onEach()
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return failures
}

/**
 * Downloads stored by the backend, with the progress of the ones running.
 *
 * An action changes its rows at once (the status it should lead to, or the row hidden) and keeps them
 * pending until the server's list shows that status: a running download that is paused stays
 * "downloading" on the server until its thread stops, and must not be offered Resume before (the server
 * answers 409). A failed request puts the rows back.
 */
export function useDownloads() {
  const [serverVideos, setServerVideos] = useState<Video[]>([])
  const [progress, setProgress] = useState<Record<number, DownloadProgress>>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  // Status each changed row should show until the server shows it too, with when it was set.
  const [expected, setExpected] = useState<ReadonlyMap<number, { status: Expected; since: number }>>(new Map())
  const [bulk, setBulk] = useState<BulkProgress | null>(null)

  const refresh = useCallback(() => {
    return Promise.all([listDownloads(), fetchProgress()])
      .then(([list, running]) => {
        setServerVideos(list)
        setProgress(Object.fromEntries(running.map((item) => [item.id, item] as const)))
        setFailed(false)
        // An expectation ends once the server agrees, or after a while (the server's word wins then).
        const now = Date.now()
        const byId = new Map(list.map((video) => [video.id, video.download_status] as const))
        setExpected((current) => {
          const kept = [...current].filter(([id, { status, since }]) => {
            const actual = byId.get(id)
            const agrees = status === 'removed' ? actual === undefined : actual === status
            return !agrees && now - since < EXPECT_MS
          })
          return kept.length === current.size ? current : new Map(kept)
        })
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const videos = useMemo(() => {
    if (expected.size === 0) {
      return serverVideos
    }
    return serverVideos.flatMap((video) => {
      const change = expected.get(video.id)
      if (!change) return [video]
      if (change.status === 'removed') return []
      return [{ ...video, download_status: change.status }]
    })
  }, [serverVideos, expected])

  // While an expectation waits for the server, the list keeps being read so it is confirmed soon.
  const hasActive =
    expected.size > 0 ||
    videos.some((video) => video.download_status === 'queued' || video.download_status === 'downloading')
  usePolling(refresh, POLL_MS, hasActive)

  const mark = (ids: number[], status: Expected) => {
    const since = Date.now()
    setExpected((current) => {
      const next = new Map(current)
      ids.forEach((id) => next.set(id, { status, since }))
      return next
    })
  }

  /** A request answered: a failure puts its rows back; a success waits for the list to show the change. */
  const settle = (ids: number[], ok: boolean) => {
    if (!ok) {
      setExpected((current) => new Map([...current].filter(([id]) => !ids.includes(id))))
    }
  }

  // Rows whose change the server has not shown yet: their action button spins and they take no other action.
  const pending = useMemo<ReadonlySet<number>>(() => new Set(expected.keys()), [expected])

  /** Changes the rows at once, runs the request, then reads the list again. Rejects (rows put back) if it fails. */
  const act = async <T,>(ids: number[], status: Expected, action: () => Promise<T>) => {
    mark(ids, status)
    try {
      const result = await action()
      settle(ids, true)
      void refresh()
      return result
    } catch (error) {
      settle(ids, false)
      throw error
    }
  }

  /** Runs a row action on several downloads, a few at once; each row changes at once. Returns how many failed. */
  const many = async (ids: number[], kind: BulkKind) => {
    const { run, expect } = BULK[kind]
    mark(ids, expect)
    setBulk({ done: 0, total: ids.length })
    const failures = await inParallel(
      ids,
      BULK_LIMIT,
      async (id) => {
        try {
          await run(id)
          settle([id], true)
        } catch (error) {
          settle([id], false)
          throw error
        }
      },
      () => setBulk((current) => current && { ...current, done: current.done + 1 }),
    )
    setBulk(null)
    void refresh()
    return failures
  }

  const add = async (request: DownloadRequest) => {
    const video = await startDownload(request)
    await refresh()
    return video
  }

  return {
    videos,
    progress,
    loading,
    failed,
    /** Rows whose change the server has not shown yet. */
    pending,
    /** The bulk action running, or null. */
    bulk,
    add,
    refresh,
    remove: (id: number) => act([id], 'removed', () => deleteDownloadedVideo(id)),
    pause: (id: number) => act([id], 'paused', () => pauseDownload(id)),
    resume: (id: number) => act([id], 'queued', () => resumeDownload(id)),
    retry: (id: number) => act([id], 'queued', () => retryDownload(id)),
    retryAll: (ids: number[]) => act(ids, 'queued', retryAllDownloads),
    discardFailed: (ids: number[]) => act(ids, 'removed', () => discardFailedDownloads(ids)),
    cancel: (ids: number[]) => act(ids, 'removed', () => cancelDownloads(ids)),
    many,
  }
}
