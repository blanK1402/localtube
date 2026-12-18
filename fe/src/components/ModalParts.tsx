import type { ReactNode } from 'react'
import { X } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import IconButton from './IconButton'

interface ModalHeadProps {
  titleId: string
  /** With a close handler, the head ends with a close button. */
  onClose?: () => void
  children: ReactNode
}

/** Title of a dialog, with an optional close button: the same on every modal. */
export function ModalHead({ titleId, onClose, children }: ModalHeadProps) {
  const { t } = usePreferences()

  return (
    <header className="modal__head">
      <h2 id={titleId} className="modal__title">
        {children}
      </h2>
      {onClose && (
        <IconButton size="sm" label={t('channels.close')} onClick={onClose}>
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </IconButton>
      )}
    </header>
  )
}

/** Row of buttons at the bottom of a dialog, aligned to the right. */
export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="modal__actions">{children}</div>
}
