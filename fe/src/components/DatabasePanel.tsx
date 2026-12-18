import { useState } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import { apiSend } from '../services/api'
import Button from './Button'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import { SettingField, SettingsSection } from './SettingsSection'

/** The word typed to confirm. The API checks the same word. */
const CONFIRM_WORD = 'VACIAR'

/** Settings (administrators): empties the database, keeping the signed-in account. */
function DatabasePanel() {
  const { t } = usePreferences()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const empty = async () => {
    setBusy(true)
    setError(null)
    try {
      await apiSend('/maintenance/empty-database', {
        method: 'POST',
        body: JSON.stringify({ confirm: typed }),
      })
      // The lists on screen were read before: the page reads them again.
      window.location.reload()
    } catch {
      setError(t('database.failed'))
      setBusy(false)
    }
  }

  return (
    <SettingsSection
      id="settings-database"
      title={t('database.title')}
      description={t('database.description')}
    >
      <SettingField
        id="setting-database-confirm"
        label={t('database.confirmLabel')}
        message={error ? <StatusMessage error role="alert">{error}</StatusMessage> : null}
      >
        <TextInput
          id="setting-database-confirm"
          className="setting-field__input"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
        />
        <Button
          variant="danger"
          disabled={typed !== CONFIRM_WORD || busy}
          onClick={() => void empty()}
        >
          {busy ? t('database.emptying') : t('database.button')}
        </Button>
      </SettingField>
    </SettingsSection>
  )
}

export default DatabasePanel
