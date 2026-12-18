import { TriangleAlert } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import ErrorPage from './ErrorPage'

/** Shown when a screen failed while it was drawn. */
function CrashPage({ onHome }: { onHome: () => void }) {
  const { t } = usePreferences()
  return (
    <ErrorPage
      icon={TriangleAlert}
      code="500"
      title={t('crash.title')}
      text={t('crash.text')}
      homeLabel={t('crash.home')}
      onHome={onHome}
    />
  )
}

export default CrashPage
