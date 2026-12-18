import { ShieldAlert } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import ErrorPage from './ErrorPage'

/** Shown to an account that opens a screen of the administrators. */
function AccessDeniedPage() {
  const { t } = usePreferences()
  return (
    <ErrorPage
      icon={ShieldAlert}
      code="403"
      title={t('accessDenied.title')}
      text={t('accessDenied.text')}
      homeLabel={t('accessDenied.home')}
    />
  )
}

export default AccessDeniedPage
