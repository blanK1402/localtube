import type { ReactNode } from 'react'

import './PageColumn.css'

interface PageColumnProps {
  className?: string
  children: ReactNode
}

/** Column that holds a page: stacked sections, centred, with the same width on every page. */
function PageColumn({ className, children }: PageColumnProps) {
  return <section className={['page-column', className].filter(Boolean).join(' ')}>{children}</section>
}

export default PageColumn
