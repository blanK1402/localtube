/** Hand-over of the playing <video> from the watch page to the mini player. */

/** Screens where dragging the video down sends it to the mini player: a phone held upright. */
const MINIMIZE_QUERY = '(max-width: 1000px) and (orientation: portrait)'

export function canMinimizeByDrag(): boolean {
  return window.matchMedia(MINIMIZE_QUERY).matches
}

/** The place of the mini player on the screen. */
export function miniPlayerRect(): DOMRect {
  const probe = document.createElement('div')
  probe.className = 'mini-player'
  probe.style.visibility = 'hidden'
  probe.style.pointerEvents = 'none'
  document.body.appendChild(probe)
  const rect = probe.getBoundingClientRect()
  probe.remove()
  return rect
}

let parking: HTMLDivElement | null = null

/** Moves `element` into the parking box, which sits over the place where the element is now, and returns that place. */
export function parkVideo(element: HTMLVideoElement, rounded = true): DOMRect {
  const rect = element.getBoundingClientRect()
  if (!parking) {
    parking = document.createElement('div')
    parking.setAttribute('aria-hidden', 'true')
    document.body.appendChild(parking)
  }
  parking.getAnimations().forEach((animation) => animation.cancel())
  parking.style.cssText =
    `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;` +
    'z-index:60;overflow:hidden;pointer-events:none;background-color:#000;transform-origin:0 0;' +
    `border-radius:${rounded ? 10 : 0}px`
  parking.appendChild(element)
  return rect
}

/** Flies the parking box from where it is to `to`. */
export function flyParked(to: DOMRect, duration: number, easing: string): Promise<void> {
  if (!parking) {
    return Promise.resolve()
  }
  const from = parking.getBoundingClientRect()
  const transform =
    `translate(${to.left - from.left}px, ${to.top - from.top}px) ` +
    `scale(${to.width / from.width}, ${to.height / from.height})`
  return parking
    .animate([{ transform: 'none' }, { transform }], { duration, easing, fill: 'forwards' })
    .finished.then(
      () => undefined,
      () => undefined,
    )
}

/** Hides the parking box once the video has been taken from it. */
export function clearParking(): void {
  if (parking) {
    parking.getAnimations().forEach((animation) => animation.cancel())
    parking.style.cssText = 'display:none'
  }
}

/** Stops a <video> nobody shows any more and lets go of its file, so it does not keep downloading. */
export function releaseVideo(element: HTMLVideoElement): void {
  element.pause()
  element.removeAttribute('src')
  element.load()
  element.remove()
  clearParking()
}

let backdrop: HTMLDivElement | null = null
/** Whether the backdrop is covering, or going to cover, the watch page. */
let covering = false
/** The fade that is covering the watch page, while it runs. */
let coverFade: Animation | null = null
/** How much faster than the video the watch page fades out during the drag. */
const DIM_SPEED = 1.6

function getBackdrop(): HTMLDivElement {
  if (!backdrop) {
    backdrop = document.createElement('div')
    backdrop.setAttribute('aria-hidden', 'true')
    backdrop.style.cssText =
      // Below the sticky video of a phone's watch page (z-index 30, WatchPage.css), above the feed cards (z-index 2).
      'position:fixed;top:0;right:0;left:0;z-index:25;opacity:0;pointer-events:none;' +
      'background-color:var(--bg);will-change:opacity'
    document.body.appendChild(backdrop)
  }
  return backdrop
}

/** Bottom edge of the backdrop: the top of the bottom bar on phones, or the screen's bottom. */
function backdropBottom(): number {
  const bar = document.querySelector('.sidebar')?.getBoundingClientRect()
  return bar && bar.top > window.innerHeight / 2 ? window.innerHeight - bar.top : 0
}

/** Moves the backdrop's opacity to `to`, from wherever it is now. */
function fadeBackdrop(to: number, duration: number): Animation | null {
  const layer = getBackdrop()
  const from = getComputedStyle(layer).opacity
  layer.getAnimations().forEach((animation) => animation.cancel())
  layer.style.opacity = String(to)
  return duration > 0 ? layer.animate([{ opacity: from }, { opacity: String(to) }], { duration, easing: 'ease-out' }) : null
}

/** Covers the watch page by `amount`, from 0 to 1, while the finger drags the video. */
export function dimBackdrop(amount: number): void {
  const layer = getBackdrop()
  if (!covering) {
    covering = true
    layer.style.bottom = `${backdropBottom()}px`
  }
  layer.getAnimations().forEach((animation) => animation.cancel())
  layer.style.opacity = String(Math.min(amount * DIM_SPEED, 1))
}

/** Covers the watch page fully, once the video was let go on its way to the mini player. */
export function coverBackdrop(duration: number): void {
  if (!covering) {
    covering = true
    getBackdrop().style.bottom = `${backdropBottom()}px`
  }
  coverFade = fadeBackdrop(1, duration)
}

/** Resolves once the watch page is fully covered, so the page can change to the feed out of sight. */
export function whenBackdropCovered(): Promise<void> {
  const fade = coverFade?.playState === 'running' ? coverFade : null
  return fade
    ? fade.finished.then(
        () => undefined,
        () => undefined,
      )
    : Promise.resolve()
}

/** Uncovers the page: the feed fades in, or the watch page comes back after a short drag. */
export function revealBackdrop(duration = 220): void {
  if (!covering) {
    return
  }
  covering = false
  const pending = coverFade?.playState === 'running' ? coverFade : null
  coverFade = null
  if (!pending) {
    fadeBackdrop(0, duration)
    return
  }
  void pending.finished.then(
    () => {
      if (!covering) {
        fadeBackdrop(0, duration)
      }
    },
    () => undefined,
  )
}
