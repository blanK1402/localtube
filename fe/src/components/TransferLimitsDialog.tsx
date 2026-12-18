import { useId, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import Modal from './Modal'
import { ModalHead } from './ModalParts'
import TransferLimitFields, { type TransferLimitFieldsProps } from './TransferLimitFields'
import './TransferLimitsDialog.css'

/**
 * The button of a downloads page that opens its workers and speed limit. The YouTube page and the
 * anime page each bring their own values and texts; the dialog is the same.
 */
function TransferLimitsDialog(props: TransferLimitFieldsProps) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(false)
  const titleId = useId()

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
        {t('limits.open')}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} labelledBy={titleId} size="md">
        <div className="modal__body">
          <ModalHead titleId={titleId} onClose={() => setOpen(false)}>
            {t('limits.open')}
          </ModalHead>
          <div className="limits-dialog__fields">
            <TransferLimitFields {...props} />
          </div>
        </div>
      </Modal>
    </>
  )
}

export default TransferLimitsDialog
