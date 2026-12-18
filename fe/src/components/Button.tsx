import type { ButtonHTMLAttributes } from 'react'

import './Button.css'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `default` is a quiet surface, `primary` the main action of a block, `danger` a destructive confirmation, and `text-danger` a destructive action that stays quiet. */
  variant?: 'default' | 'primary' | 'danger' | 'text-danger'
  /** `lg` is the taller button of the forms. */
  size?: 'md' | 'lg'
  /** Shows a spinner over the label (the button keeps its width) and blocks clicks: `aria-busy` and `disabled` together. */
  loading?: boolean
}

/** Button of the app. */
function Button({
  variant = 'default',
  size = 'md',
  loading = false,
  className,
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  const classes = ['button', `button--${variant}`, `button--${size}`, loading ? 'button--loading' : '', className]
    .filter(Boolean)
    .join(' ')
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <span className="button__content">{children}</span>
      {loading ? <span className="spinner button__spinner" aria-hidden="true" /> : null}
    </button>
  )
}

export default Button
