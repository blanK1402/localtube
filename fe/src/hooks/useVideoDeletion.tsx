import { useState } from 'react'

import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../context/useToast'
import { useUser } from '../context/useUser'
import { usePreferences } from '../preferences/usePreferences'
import { deleteSelectedVideos } from '../services/videoManagement'
import type { Video } from '../types/video'

/**
 * The delete of a video from a list of cards: the confirmation, the deletion itself, and the
 * toast that says how it went. `onRemoved` takes the video off the list it came from.
 * Callers pass `requestDelete` to the cards (VideoCard shows the button when it is given; only
 * administrators get it) and
 * render `dialog` next to the list.
 */
export function useVideoDeletion(onRemoved: (id: number) => void) {
  const { t } = usePreferences()
  const { isAdmin } = useUser()
  const [pending, setPending] = useState<Video | null>(null)
  const toast = useToast()

  const confirm = async () => {
    if (!pending) {
      return
    }
    try {
      const response = await deleteSelectedVideos([pending.id])
      if (response.deleted_files + response.deleted_rows === 0) {
        toast.error(t('home.deleteFailed'))
      } else {
        onRemoved(pending.id)
        toast.success(t('home.deleted', { title: pending.title }))
      }
    } catch {
      toast.error(t('home.deleteFailed'))
    } finally {
      setPending(null)
    }
  }

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t('home.deleteTitle')}
      message={pending ? t('home.deleteMessage', { title: pending.title }) : ''}
      confirmLabel={t('home.deleteTitle')}
      danger
      onConfirm={confirm}
      onCancel={() => setPending(null)}
    />
  )

  // Users do not delete videos: without requestDelete the cards show no delete button.
  return { requestDelete: isAdmin ? setPending : undefined, dialog }
}
