import { useId, type ReactNode } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import Modal from './Modal'
import { ModalActions, ModalHead } from './ModalParts'
import './ConfirmDialog.css'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: ReactNode
  /** Something between the message and the buttons, such as a choice. */
  extra?: ReactNode
  confirmLabel: string
  /** Paints the confirm button as destructive, for deletions. */
  danger?: boolean
  /** Only the confirm button is shown: for a notice that needs no answer. */
  singleAction?: boolean
  onConfirm: () => void
  /** Called when the dialog is dismissed: cancel, Escape or a click outside it. */
  onCancel: () => void
}

/** Confirmation in the app's own style, in place of the browser's `window.confirm`. */
function ConfirmDialog({
  open,
  title,
  message,
  extra,
  confirmLabel,
  danger = false,
  singleAction = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = usePreferences()
  const titleId = useId()
  const messageId = useId()

  return (
    <Modal
      open={open}
      onClose={onCancel}
      labelledBy={titleId}
      describedBy={messageId}
      size="sm"
    >
      <div className="modal__body">
        <ModalHead titleId={titleId}>{title}</ModalHead>
        <div id={messageId} className="confirm__message">
          {message}
        </div>
        {extra}
        <ModalActions>
          {!singleAction && <Button onClick={onCancel}>{t('common.cancel')}</Button>}
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </ModalActions>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
