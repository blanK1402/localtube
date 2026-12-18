import { type ReactNode } from 'react'

/** A card of the page: a title with its count, an action on the right, then the content. */
export function Panel({ title, count, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="user-edit__panel">
      <header className="user-edit__panel-head">
        <h2 className="user-edit__panel-title">
          {title}
          {count !== undefined && <span className="user-edit__count">{count}</span>}
        </h2>
        {action}
      </header>
      {children}
    </section>
  )
}

/** One field of the account form: its label above, the control, and an optional hint. */
export function Field({ id, label, hint, children }: { id?: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="user-edit__field">
      {id ? (
        <label htmlFor={id} className="user-edit__label">{label}</label>
      ) : (
        <span className="user-edit__label">{label}</span>
      )}
      {children}
      {hint && <p className="user-edit__hint">{hint}</p>}
    </div>
  )
}

/** Account data: name, picture, role and password. An empty password keeps the current one. */

