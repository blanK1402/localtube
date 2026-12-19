import { videoFileUrl } from '../services/videoPlayer'
import type { Video } from '../types/video'

/** Seconds fetched of each of the Shorts after the current one, at the start and beside it. */
const NEIGHBOUR_SECONDS = 5

/** Shorts that are fetched ahead, by YouTube id. Each element is taken once, by the player that shows it. */
const made = new Map<string, HTMLVideoElement>()
/** Elements already given to a player: a fetch still running for them must not pause them. */
const taken = new WeakSet<HTMLVideoElement>()

/**
 * The element of a Short fetched ahead, made the first time it is asked for. It starts muted; a
 * neighbour of the Short on screen shows it paused at its first frame.
 */
function shortElementOf(video: Video): HTMLVideoElement {
  let element = made.get(video.video_id)
  if (!element) {
    element = document.createElement('video')
    element.preload = 'auto'
    element.muted = true
    element.playsInline = true
    element.disablePictureInPicture = true
    element.disableRemotePlayback = true
    element.src = videoFileUrl(video.id)
    made.set(video.video_id, element)
  }
  return element
}

/** Gives the fetched element of a Short to the player that shows it. `null` when it was not fetched ahead. */
export function takeShortElement(videoId: string): HTMLVideoElement | null {
  const element = made.get(videoId) ?? null
  made.delete(videoId)
  if (element) {
    taken.add(element)
  }
  return element
}

/** Stops and lets go of the fetched elements that are not in `keep`, so they stop downloading. */
export function releaseShortsExcept(keep: Set<string>): void {
  for (const [videoId, element] of made) {
    if (!keep.has(videoId)) {
      element.pause()
      element.removeAttribute('src')
      element.load()
      made.delete(videoId)
    }
  }
}

/**
 * Plays a Short muted, in the background, until it reaches `until` seconds (or its end when
 * `until` is 'end'). The data it plays is kept by the element, so the player that shows it later
 * does not fetch it again. Resolves when that point is reached, or when `stopped` says to stop.
 */
function warm(video: Video, until: number | 'end', stopped: () => boolean): Promise<void> {
  const element = shortElementOf(video)
  return new Promise((resolve) => {
    // Once a player has taken the element, it is playing on screen: the fetch leaves it alone.
    const reached = () =>
      taken.has(element) ||
      stopped() ||
      element.error !== null ||
      (until === 'end' ? element.ended : element.currentTime >= until)
    const finish = () => {
      element.removeEventListener('timeupdate', check)
      element.removeEventListener('ended', check)
      if (!taken.has(element)) {
        element.pause()
      }
      resolve()
    }
    const check = () => {
      if (reached()) {
        finish()
      }
    }
    if (reached()) {
      finish()
      return
    }
    element.addEventListener('timeupdate', check)
    element.addEventListener('ended', check)
    element.play().catch(finish)
  })
}

/** Progress of the Short on screen, fed by its player. */
export interface Ladder {
  progress(time: number, duration: number): void
  stop(): void
}

/**
 * Fetches the Shorts after the one on screen, in this order: the first 5 seconds of each of the
 * next two at once, beside the current one, then the current one to its end (it keeps playing),
 * and then the next two in full. Stopping the ladder stops the background fetching at its next step.
 */
export function startLadder(upcoming: Video[]): Ladder {
  let stopped = false
  let time = 0
  let duration = 0
  let waiting: { when: number | 'end'; resolve: () => void }[] = []

  const isReached = (when: number | 'end') => {
    if (duration <= 0) {
      return false
    }
    return when === 'end' ? time >= duration - 1 : time >= Math.min(when, duration - 1)
  }
  const wake = () => {
    waiting = waiting.filter((entry) => {
      if (isReached(entry.when)) {
        entry.resolve()
        return false
      }
      return true
    })
  }
  const reached = (when: number | 'end') =>
    new Promise<void>((resolve) => {
      waiting.push({ when, resolve })
      wake()
    })
  const isStopped = () => stopped

  const run = async () => {
    // The first seconds of both neighbours load at once, beside the current Short, so a drag
    // shows their first frame at once.
    await Promise.all(upcoming.slice(0, 2).map((next) => warm(next, NEIGHBOUR_SECONDS, isStopped)))
    await reached('end')
    for (const next of upcoming.slice(0, 2)) {
      if (stopped) {
        return
      }
      await warm(next, 'end', isStopped)
    }
  }
  void run()

  return {
    progress(nextTime, nextDuration) {
      if (stopped) {
        return
      }
      time = nextTime
      duration = nextDuration
      wake()
    },
    stop() {
      stopped = true
      waiting = []
    },
  }
}
