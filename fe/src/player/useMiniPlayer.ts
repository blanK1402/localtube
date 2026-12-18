import { createContext, useContext } from 'react'

import type { Video } from '../types/video'

/** The video that plays in the mini player, and the second it starts from. */
/** A playing <video> on its way back from the mini player to the watch page. */
export interface ReturningVideo {
  element: HTMLVideoElement
  /** Where it is on the screen, over the mini player, so the watch page player can grow from there. */
  from: DOMRect
}

export interface MiniState {
  video: Video
  startAt: number
  /** The <video> of the watch page, still playing, handed over by the drag. */
  element?: HTMLVideoElement
}

/** What can be done with the mini player. */
export interface MiniPlayerActions {
  /** Shows the video in the mini player, starting at `time` seconds. */
  minimize: (video: Video, time: number, element?: HTMLVideoElement) => void
  close: () => void
  /** Takes the mini player out of the way and remembers the second the watch page resumes at. */
  expand: (videoId: string, time: number, element?: HTMLVideoElement) => void
  /** The second the watch page of `videoId` resumes at, once; null when there is none. */
  takeResume: (videoId: string) => number | null
  /** The <video> of `videoId` coming back from the mini player, once; null when there is none. */
  takeReturning: (videoId: string) => ReturningVideo | null
}

interface MiniPlayerValue extends MiniPlayerActions {
  /** The video in the mini player, or null when there is none. */
  mini: MiniState | null
}

export const MiniPlayerStateContext = createContext<MiniState | null>(null)
export const MiniPlayerActionsContext = createContext<MiniPlayerActions | null>(null)

/** The actions of the mini player. */
export function useMiniPlayerActions(): MiniPlayerActions {
  const context = useContext(MiniPlayerActionsContext)
  if (!context) {
    throw new Error('useMiniPlayerActions must be used inside MiniPlayerProvider')
  }
  return context
}

/** The video in the mini player and its actions. */
export function useMiniPlayer(): MiniPlayerValue {
  const actions = useMiniPlayerActions()
  const mini = useContext(MiniPlayerStateContext)
  return { ...actions, mini }
}
