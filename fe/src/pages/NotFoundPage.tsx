import { SearchX } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import ErrorPage from './ErrorPage'

/** Shown for an address the app does not have. */
function NotFoundPage() {
  const { t } = usePreferences()
  return (
    <ErrorPage
      icon={SearchX}
      code="404"
      title={t('notFound.title')}
      text={t('notFound.text')}
      homeLabel={t('notFound.home')}
    />
  )
}

export default NotFoundPage
