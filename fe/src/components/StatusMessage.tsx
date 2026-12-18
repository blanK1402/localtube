import { CircleAlert, RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import './StatusMessage.css'

interface StatusMessageProps {
  children: ReactNode
  /** Shows the message as an error, in the danger color. */
  error?: boolean
  /** `empty` is the message that fills a list with nothing in it: centered and with room. */
  variant?: 'note' | 'empty'
  role?: 'status' | 'alert'
  /** The `data-testid` of the message, for the tests. */
  testId?: string
  /** The reason behind an error (the server's message), in smaller text under it. */
  detail?: string | null
  /** Shows a button that asks for the data again: for a failed load, where another try may work. */
  onRetry?: () => void
}

/** Text that says the state of a list or a page: nothing in it yet, or a failure. */
function StatusMessage({ children, error = false, variant = 'note', role, testId, onRetry, detail }: StatusMessageProps) {
  const { t } = usePreferences()
  const classes = ['status-message', `status-message--${variant}`, error ? 'status-message--error' : '']
    .filter(Boolean)
    .join(' ')

  return (
    <p className={classes} role={role} data-testid={testId}>
      {error && variant === 'note' && <CircleAlert size={16} aria-hidden="true" className="status-message__icon" />}
      <span className="status-message__body">
        {children}
        {detail && <span className="status-message__detail">{detail}</span>}
      </span>
      {onRetry && (
        <>
          {' '}
          <Button size="md" onClick={onRetry} className="status-message__retry">
            <RotateCw size={14} aria-hidden="true" />
            {t('common.retry')}
          </Button>
        </>
      )}
    </p>
  )
}

export default StatusMessage
