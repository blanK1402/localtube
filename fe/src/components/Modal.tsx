import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'

import './Modal.css'

interface ModalProps {
  /** The dialog is shown while this is true. */
  open: boolean
  /** Called when the dialog is dismissed: Escape, or a click outside it. */
  onClose: () => void
  /** Id of the element with the title. */
  labelledBy: string
  /** Id of the element with the message, when there is one. */
  describedBy?: string
  /** Width of the dialog: `sm` for a question, `md` for a short form. Without it, the class sets the width. */
  size?: 'sm' | 'md'
  /** Extra class of the dialog, for what is its own. */
  className?: string
  children: ReactNode
}

/** Modal dialog on the native dialog element: it traps the focus, covers the page and closes with Escape. */
function Modal({ open, onClose, labelledBy, describedBy, size, className, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) {
      onClose()
    }
  }

  return (
    <dialog
      ref={ref}
      className={['modal', size ? `modal--${size}` : '', className ?? ''].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={handleClick}
    >
      {children}
    </dialog>
  )
}

export default Modal
