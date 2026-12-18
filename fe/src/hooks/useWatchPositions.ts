import { useEffect, useSyncExternalStore } from 'react'

import { useActiveUser } from '../context/useUser'
import { apiFetch } from '../services/api'
import type { Video } from '../types/video'

interface WatchPositionRead {
  video_id: number
  last_position: number
}

/** Second where an account left each video, by video id. */
type Positions = Record<number, number>

let positionsByUser = new Map<number, Positions>()
const loadedUsers = new Set<number>()
const loadingUsers = new Set<number>()
const listeners = new Set<() => void>()

function publish(next: Map<number, Positions>) {
  positionsByUser = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return positionsByUser
}

/** Asks the server for the positions of an account, once. */
function loadPositions(userId: number) {
  if (loadedUsers.has(userId) || loadingUsers.has(userId)) {
    return
  }
  loadingUsers.add(userId)

  apiFetch<WatchPositionRead[]>(`/users/${userId}/watched-videos/positions`)
    .then((rows) => {
      const fromServer = Object.fromEntries(rows.map((row) => [row.video_id, row.last_position] as const))
      const reported = positionsByUser.get(userId) ?? {}
      publish(new Map(positionsByUser).set(userId, { ...fromServer, ...reported }))
    })
    .catch(() => {
      publish(new Map(positionsByUser).set(userId, positionsByUser.get(userId) ?? {}))
    })
    .finally(() => {
      loadingUsers.delete(userId)
      loadedUsers.add(userId)
    })
}

/** Stores the second an account left a video at. */
export function recordWatchPosition(userId: number, videoId: number, position: number) {
  const current = positionsByUser.get(userId) ?? {}
  publish(new Map(positionsByUser).set(userId, { ...current, [videoId]: position }))
}

/** Second where the active account left the video, or 0 when it never left it part-way. */
export function useWatchPosition(video: Video): number {
  const userId = useActiveUser().id
  const positions = useSyncExternalStore(subscribe, getSnapshot)

  useEffect(() => {
    loadPositions(userId)
  }, [userId])

  return positions.get(userId)?.[video.id] ?? 0
}
