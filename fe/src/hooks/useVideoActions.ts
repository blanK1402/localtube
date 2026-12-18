import { useEffect, useSyncExternalStore } from 'react'

import { useToast } from '../context/useToast'
import { useActiveUser } from '../context/useUser'
import { usePreferences } from '../preferences/usePreferences'
import { apiFetch } from '../services/api'
import type { Video } from '../types/video'

interface UserDetail {
  id: number
  liked_video_ids: number[]
  disliked_video_ids: number[]
  followed_channel_ids: number[]
}

interface AccountSnapshot {
  userId: number
  detail: UserDetail | null
}

let snapshot: AccountSnapshot | null = null
const listeners = new Set<() => void>()

function publish(next: AccountSnapshot) {
  snapshot = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return snapshot
}

/** Likes, dislikes and subscriptions of the active account for one video. */
/** Actions of a video of a local folder: it has no likes or channel, so every action is off. */
const NO_ACTIONS = {
  liked: false,
  disliked: false,
  subscribed: false,
  canSubscribe: false,
  toggleLike: () => undefined,
  toggleDislike: () => undefined,
  toggleSubscribe: () => undefined,
}

export function useVideoActions(video: Video | null) {
  const userId = useActiveUser().id
  const { t } = usePreferences()
  const toast = useToast()
  const account = useSyncExternalStore(subscribe, getSnapshot)
  const detail = account?.userId === userId ? account.detail : null

  useEffect(() => {
    if (snapshot?.userId !== userId) {
      publish({ userId, detail: null })
    }
    apiFetch<UserDetail>(`/users/${userId}`)
      .then((data) => {
        if (snapshot?.userId === userId) {
          publish({ userId, detail: data })
        }
      })
      .catch(() => undefined)
  }, [userId])

  if (video === null) {
    return NO_ACTIONS
  }

  const liked = detail?.liked_video_ids.includes(video.id) ?? false
  const disliked = detail?.disliked_video_ids.includes(video.id) ?? false
  const channelPk = video.channel_pk
  const canSubscribe = channelPk !== null
  const subscribed = channelPk !== null && (detail?.followed_channel_ids.includes(channelPk) ?? false)

  const change = (path: string, method: 'POST' | 'DELETE', guess: (account: UserDetail) => UserDetail) => {
    const before = snapshot?.userId === userId ? snapshot.detail : null
    if (before) {
      publish({ userId, detail: guess(before) })
    }
    apiFetch<UserDetail>(`/users/${userId}${path}`, { method })
      .then((data) => {
        if (snapshot?.userId === userId) {
          publish({ userId, detail: data })
        }
      })
      .catch(() => {
        if (snapshot?.userId === userId && before) {
          publish({ userId, detail: before })
        }
        toast.error(t('video.changeFailed'))
      })
  }

  const withId = (ids: number[], id: number, on: boolean) =>
    on ? (ids.includes(id) ? ids : [...ids, id]) : ids.filter((current) => current !== id)

  return {
    liked,
    disliked,
    subscribed,
    canSubscribe,
    // A like replaces a dislike and the other way round, as the server does. The guess applies
    // that at once, so the old button does not stay lit until the response arrives.
    toggleLike: () =>
      change(`/likes/${video.id}`, liked ? 'DELETE' : 'POST', (account) => ({
        ...account,
        liked_video_ids: withId(account.liked_video_ids, video.id, !liked),
        disliked_video_ids: !liked
          ? withId(account.disliked_video_ids, video.id, false)
          : account.disliked_video_ids,
      })),
    toggleDislike: () =>
      change(`/dislikes/${video.id}`, disliked ? 'DELETE' : 'POST', (account) => ({
        ...account,
        disliked_video_ids: withId(account.disliked_video_ids, video.id, !disliked),
        liked_video_ids: !disliked
          ? withId(account.liked_video_ids, video.id, false)
          : account.liked_video_ids,
      })),
    toggleSubscribe: () => {
      if (channelPk !== null) {
        change(`/follows/${channelPk}`, subscribed ? 'DELETE' : 'POST', (account) => ({
          ...account,
          followed_channel_ids: withId(account.followed_channel_ids, channelPk, !subscribed),
        }))
      }
    },
  }
}
