import { usePreferences } from '../preferences/usePreferences'
import PreferenceRows from './PreferenceRows'
import { SettingsSection } from './SettingsSection'

/** Appearance and language of the app, on the settings page. */
function PreferencesPanel() {
  const { t } = usePreferences()

  return (
    <SettingsSection
      id="settings-preferences"
      title={t('settings.preferences.title')}
      description={t('settings.preferences.description')}
    >
      <PreferenceRows />
    </SettingsSection>
  )
}

export default PreferencesPanel
