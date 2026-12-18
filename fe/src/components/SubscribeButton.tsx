import { usePreferences } from '../preferences/usePreferences'
import './SubscribeButton.css'

interface SubscribeButtonProps {
  /** Whether the reader is subscribed to the channel. */
  subscribed: boolean
  onToggle: () => void
  /** Extra class, for the place where the button sits. */
  className?: string
}

/** Subscribe button of a channel. */
function SubscribeButton({ subscribed, onToggle, className }: SubscribeButtonProps) {
  const { t } = usePreferences()
  const classes = ['subscribe-button', subscribed && 'subscribe-button--on', className]
    .filter(Boolean)
    .join(' ')

  return (
    <button type="button" className={classes} aria-pressed={subscribed} onClick={onToggle}>
      <span className="subscribe-button__labels">
        <span className="subscribe-button__label" aria-hidden={subscribed || undefined}>
          {t('watch.subscribe')}
        </span>
        <span className="subscribe-button__label" aria-hidden={!subscribed || undefined}>
          {t('watch.subscribed')}
        </span>
      </span>
    </button>
  )
}

export default SubscribeButton
