import type { ReactNode } from 'react'

import './SettingsSection.css'

interface SettingsSectionProps {
  id: string
  title: string
  description?: string
  children: ReactNode
}

/** A group of settings on the settings page: a title, a short description, then its fields. */
export function SettingsSection({ id, title, description, children }: SettingsSectionProps) {
  return (
    <section className="settings-section" aria-labelledby={`${id}-title`}>
      <header className="settings-section__head">
        <h2 id={`${id}-title`} className="settings-section__title">
          {title}
        </h2>
        {description && <p className="settings-section__description">{description}</p>}
      </header>
      <div className="settings-section__body">{children}</div>
    </section>
  )
}

interface SettingFieldProps {
  id: string
  label: string
  /** The input and its buttons, in one row. */
  children: ReactNode
  hint?: ReactNode
  /** Result of the last save of this field. */
  message?: ReactNode
}

/** One setting: its label above, then the input with its own Save button beside it. */
export function SettingField({ id, label, children, hint, message }: SettingFieldProps) {
  return (
    <div className="setting-field">
      <label htmlFor={id} className="setting-field__label">
        {label}
      </label>
      <div className="setting-field__control">{children}</div>
      {hint && <p className="setting-field__hint">{hint}</p>}
      {message && <div className="setting-field__message">{message}</div>}
    </div>
  )
}
