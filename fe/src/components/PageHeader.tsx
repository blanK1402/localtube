import type { ReactNode } from 'react'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import './PageHeader.css'

interface PageHeaderProps {
  title: string
  /** Icon before the title. */
  icon?: LucideIcon
  /** Number shown after the title, such as the items of the list. */
  count?: number
  /** Text under the title. */
  subtitle?: ReactNode
  /** Link above the title that goes back to another page. */
  back?: { to: string; label: string }
  /** Control on the right of the header, such as the main action of the page. */
  action?: ReactNode
}

/** Title of a page, with its icon, its count, a line under it, a link back and an action when needed. */
function PageHeader({ title, icon: Icon, count, subtitle, back, action }: PageHeaderProps) {
  return (
    <header className="page-header">
      {back && (
        <Link to={back.to} className="page-header__back">
          <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
          <span>{back.label}</span>
        </Link>
      )}
      <div className="page-header__main">
        <div className="page-header__text">
          <h1 className="page-header__title">
            {Icon && <Icon size={24} strokeWidth={1.8} aria-hidden="true" />}
            {title}
            {count !== undefined && <span className="page-header__count">{count}</span>}
          </h1>
          {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
        </div>
        {action && <div className="page-header__action">{action}</div>}
      </div>
    </header>
  )
}

export default PageHeader
