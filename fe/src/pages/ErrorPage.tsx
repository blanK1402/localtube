import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import './ErrorPage.css'

interface ErrorPageProps {
  icon: LucideIcon
  /** The status shown above the title, such as 404 or 403. */
  code: string
  title: string
  text: string
  homeLabel: string
  /** Called when the home link is used, for a screen that must recover before it leaves. */
  onHome?: () => void
}

/** A full-page message for an address or a screen the user cannot see. It sits inside the app shell, so the menu still works. */
function ErrorPage({ icon: Icon, code, title, text, homeLabel, onHome }: ErrorPageProps) {
  return (
    <section className="error-page" aria-labelledby="error-page-title" data-testid="error-page">
      <Icon size={48} strokeWidth={1.5} aria-hidden="true" className="error-page__icon" />
      <p className="error-page__code" data-testid="error-code">{code}</p>
      <h1 id="error-page-title" className="error-page__title" data-testid="error-title">
        {title}
      </h1>
      <p className="error-page__text">{text}</p>
      <Link to="/" onClick={onHome} className="button button--primary button--lg error-page__home">
        {homeLabel}
      </Link>
    </section>
  )
}

export default ErrorPage
