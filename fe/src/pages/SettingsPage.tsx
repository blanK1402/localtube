import { Settings } from 'lucide-react'

import AlgorithmPanel from '../components/AlgorithmPanel'
import DatabasePanel from '../components/DatabasePanel'
import OpenSubtitlesSettingsPanel from '../components/OpenSubtitlesSettingsPanel'
import PageColumn from '../components/PageColumn'
import PageHeader from '../components/PageHeader'
import PreferencesPanel from '../components/PreferencesPanel'
import YoutubeOptionsPanel from '../components/YoutubeOptionsPanel'
import { usePreferences } from '../preferences/usePreferences'
import './SettingsPage.css'

/** Settings, `/settings`: one section per area. Each field is saved with its own button. */
function SettingsPage() {
  const { t } = usePreferences()

  return (
    <PageColumn>
      <PageHeader title={t('settings.title')} icon={Settings} subtitle={t('settings.subtitle')} />
      <div className="settings-page">
        <PreferencesPanel />
        <OpenSubtitlesSettingsPanel />
        <YoutubeOptionsPanel />
        <AlgorithmPanel />
        <DatabasePanel />
      </div>
    </PageColumn>
  )
}

export default SettingsPage
