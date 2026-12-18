import { useEffect, useId, useState } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import Modal from './Modal'
import { ModalActions, ModalHead } from './ModalParts'
import './SyncAllDialog.css'

interface SyncAllDialogProps {
  open: boolean
  /** Title of the dialog and label of its confirm button, such as "Sync". */
  title: string
  /** Videos per channel the field starts with: the last value used. */
  limit: number
  /** The largest number the field accepts. */
  max: number
  /** A sync is running: the confirm button waits for it. */
  busy: boolean
  /** Called with the number of videos per channel to sync. */
  onConfirm: (limit: number) => void
  onClose: () => void
}

/**
 * Asks how many latest videos of each channel to sync, before syncing all of them. The field takes digits
 * only, typed freely; the number must be between 1 and `max`.
 */
function SyncAllDialog({ open, title, limit, max, busy, onConfirm, onClose }: SyncAllDialogProps) {
  const { t } = usePreferences()
  const titleId = useId()
  const inputId = useId()
  const [draft, setDraft] = useState(String(limit))

  // Each time the dialog opens, the field starts again from the last value used.
  useEffect(() => {
    if (open) {
      setDraft(String(limit))
    }
  }, [open, limit])

  const value = Number(draft)
  const valid = draft !== '' && Number.isInteger(value) && value >= 1 && value <= max

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} size="sm" className="sync-all">
      <form
        className="modal__body"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid && !busy) {
            onConfirm(value)
          }
        }}
      >
        <ModalHead titleId={titleId} onClose={onClose}>
          {title}
        </ModalHead>

        <label className="sync-all__field" htmlFor={inputId}>
          <span>{t('channels.syncLimit')}</span>
          <input
            id={inputId}
            className="sync-all__input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            aria-invalid={!valid}
            aria-describedby={`${inputId}-hint`}
            onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 2))}
          />
          <span id={`${inputId}-hint`} className="sync-all__hint">
            {t('channels.syncLimitHint', { max })}
          </span>
        </label>

        <ModalActions>
          <Button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !valid} loading={busy}>
            {title}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

export default SyncAllDialog
