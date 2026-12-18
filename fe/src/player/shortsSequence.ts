import { apiFetch } from '../services/api'
import type { Video } from '../types/video'

/** Shorts that must be known after the current one, so the reader can always move on. */
const AHEAD = 2
/** Shorts asked for each time the list runs low. */
const BATCH = 5
/** Requests tried to fill the list before giving up, so an empty library does not loop. */
const FILL_ATTEMPTS = 3

interface Sequence {
  /** Account the Shorts were picked for. */
  userId: number
  /** The Shorts the reader has moved through, in the order they were seen. */
  history: Video[]
  position: number
  /** Shorts that come after the current one, not played yet. */
  queue: Video[]
  /** The request that is filling the queue now, so moves do not ask for the same Shorts twice. */
  filling: Promise<void> | null
}

let sequence: Sequence | null = null

/** The sequence that `video` belongs to. */
function sequenceFor(video: Video, userId: number): Sequence {
  const current = sequence?.history[sequence.position]
  if (!sequence || sequence.userId !== userId || current?.id !== video.id) {
    sequence = { userId, history: [video], position: 0, queue: [], filling: null }
  }
  return sequence
}

/** Asks the feed of Shorts for the account: Shorts it has not watched, downloaded, ordered by the Shorts rates. */
function fill(seq: Sequence): Promise<void> {
  seq.filling ??= (async () => {
    const seed = Math.floor(Math.random() * 2 ** 31)
    const batch = await apiFetch<Video[]>(
      `/videos/feed?user_id=${seq.userId}&format=short&status=ready&seed=${seed}&limit=${BATCH}`,
    )
    const known = new Set([...seq.history, ...seq.queue].map((item) => item.video_id))
    for (const item of batch) {
      if (!known.has(item.video_id)) {
        seq.queue.push(item)
        known.add(item.video_id)
      }
    }
  })().finally(() => {
    seq.filling = null
  })
  return seq.filling
}

/** Fills the queue until it has `AHEAD` Shorts, or the library has no more to give. */
async function ensureAhead(seq: Sequence): Promise<void> {
  for (let attempt = 0; attempt < FILL_ATTEMPTS && seq.queue.length < AHEAD; attempt += 1) {
    await fill(seq)
  }
}

/** Makes sure the Shorts after `video` are known before the reader moves. */
export async function prepareShorts(video: Video, userId: number): Promise<void> {
  await ensureAhead(sequenceFor(video, userId))
}

/** The Short that comes after `video`, or `null` when the library has none left. */
export async function nextShort(video: Video, userId: number): Promise<Video | null> {
  const seq = sequenceFor(video, userId)

  if (seq.position + 1 < seq.history.length) {
    seq.position += 1
    void ensureAhead(seq).catch(() => undefined)
    return seq.history[seq.position]
  }

  if (seq.queue.length === 0) {
    await ensureAhead(seq)
  }
  const next = seq.queue.shift() ?? null
  if (next) {
    seq.history.push(next)
    seq.position += 1
  }
  void ensureAhead(seq).catch(() => undefined)
  return next
}

/** The Short seen before `video`, or `null` when it is the first one of the sequence. */
export function previousShort(video: Video, userId: number): Video | null {
  const seq = sequenceFor(video, userId)
  if (seq.position === 0) {
    return null
  }
  seq.position -= 1
  return seq.history[seq.position]
}

/** What the carousel shows around `video`, without moving: the Short before, and the ones after. */
export interface AroundShort {
  prev: Video | null
  /** The Short after `video`, or `null` while it is not known yet. */
  next: Video | null
  /** The `AHEAD` Shorts after `video` that are known now, in order. */
  upcoming: Video[]
}

/** The Shorts around `video`. Known Shorts only: call `prepareShorts` to get the ones still missing. */
export function aroundShort(video: Video, userId: number): AroundShort {
  const seq = sequenceFor(video, userId)
  const upcoming = [...seq.history.slice(seq.position + 1), ...seq.queue].slice(0, AHEAD)
  return {
    prev: seq.position > 0 ? seq.history[seq.position - 1] : null,
    next: upcoming[0] ?? null,
    upcoming,
  }
}
