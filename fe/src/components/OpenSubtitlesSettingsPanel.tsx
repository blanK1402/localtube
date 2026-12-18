import { useState, type FormEvent, type ReactNode } from 'react'

import { useApiResource } from '../hooks/useApiResource'
import { usePreferences } from '../preferences/usePreferences'
import {
  OPENSUBTITLES_SETTINGS_PATH,
  saveOpenSubtitlesSettings,
  type OpenSubtitlesSettings,
  type OpenSubtitlesSettingsChange,
} from '../services/opensubtitles'
import Button from './Button'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import { SettingField, SettingsSection } from './SettingsSection'
import { useToast } from '../context/useToast'
import './OpenSubtitlesSettingsPanel.css'

type Field = 'api_key' | 'username' | 'password'
type Result = { ok: boolean; text: string }

const SIGN_UP_URL = 'https://www.opensubtitles.com/'

/** The text of an error, or the given fallback when the error has no text. */
function reasonOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** The result of the last save of one field, shown under it. A successful save shows nothing. */
function resultNode(result: Result | undefined): ReactNode {
  if (!result || result.ok) {
    return null
  }
  return (
    <StatusMessage error role="alert">
      {result.text}
    </StatusMessage>
  )
}

/**
 * Settings: the OpenSubtitles account. The three values are always shown as plain text.
 * Each field is saved with its own button.
 */
function OpenSubtitlesSettingsPanel() {
  const { t } = usePreferences()
  const toast = useToast()
  const settings = useApiResource<OpenSubtitlesSettings>(OPENSUBTITLES_SETTINGS_PATH)
  // The fields show the saved username until the user types; a draft exists only for typed fields.
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({})
  const [saving, setSaving] = useState<Field | null>(null)
  const [results, setResults] = useState<Partial<Record<Field, Result>>>({})

  const data = settings.data
  const value = (field: Field): string => {
    if (draft[field] !== undefined) {
      return draft[field] ?? ''
    }
    return data?.[field] ?? ''
  }

  /** Types into a field: its saved mark goes, so the button says Save again. */
  const edit = (field: Field, next: string) => {
    setDraft((current) => ({ ...current, [field]: next }))
    setResults((current) => ({ ...current, [field]: undefined }))
  }

  const saveLabel = (field: Field) => (results[field]?.ok ? t('settings.savedButton') : t('settings.save'))

  /** Saves one field, and only that one. */
  const saveField = async (field: Field, event: FormEvent) => {
    event.preventDefault()
    const change: OpenSubtitlesSettingsChange = {}
    change[field] = (draft[field] ?? '').trim()
    setSaving(field)
    setResults((current) => ({ ...current, [field]: undefined }))
    try {
      const saved = await saveOpenSubtitlesSettings(change)
      settings.setData(saved)
      setDraft((current) => ({ ...current, [field]: undefined }))
      setResults((current) => ({ ...current, [field]: { ok: true, text: '' } }))
      toast.success(t('settings.saved'))
    } catch (reason) {
      setResults((current) => ({
        ...current,
        [field]: { ok: false, text: reasonOf(reason, t('settings.saveFailed')) },
      }))
    } finally {
      setSaving(null)
    }
  }

  return (
    <SettingsSection
      id="settings-opensubtitles"
      title={t('settings.opensubtitles.title')}
      description={t('settings.opensubtitles.description')}
    >
      {settings.error && <StatusMessage error>{t('settings.opensubtitles.loadFailed')}</StatusMessage>}

      <SettingField
        id="setting-opensubtitles-api-key"
        label={t('settings.opensubtitles.apiKey')}
        hint={
          <>
            {t('settings.opensubtitles.keyHint')}{' '}
            <a href={SIGN_UP_URL} target="_blank" rel="noreferrer">
              {t('settings.opensubtitles.signUp')}
            </a>
          </>
        }
        message={resultNode(results.api_key)}
      >
        <form className="opensubtitles-field" onSubmit={(event) => saveField('api_key', event)}>
          <TextInput
            id="setting-opensubtitles-api-key"
            className="setting-field__input"
            value={value('api_key')}
            placeholder={t('settings.opensubtitles.notSet')}
            onChange={(event) => edit('api_key', event.target.value)}
            autoComplete="off"
            disabled={!data}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!data || saving !== null || draft.api_key === undefined}
          >
            {saveLabel('api_key')}
          </Button>
        </form>
      </SettingField>

      <SettingField
        id="setting-opensubtitles-username"
        label={t('settings.opensubtitles.username')}
        hint={t('settings.opensubtitles.usernameHint')}
        message={resultNode(results.username)}
      >
        <form className="opensubtitles-field" onSubmit={(event) => saveField('username', event)}>
          <TextInput
            id="setting-opensubtitles-username"
            className="setting-field__input"
            value={value('username')}
            onChange={(event) => edit('username', event.target.value)}
            autoComplete="off"
            disabled={!data}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!data || saving !== null || draft.username === undefined}
          >
            {saveLabel('username')}
          </Button>
        </form>
      </SettingField>

      <SettingField
        id="setting-opensubtitles-password"
        label={t('settings.opensubtitles.password')}
        message={resultNode(results.password)}
      >
        <form className="opensubtitles-field" onSubmit={(event) => saveField('password', event)}>
          <TextInput
            id="setting-opensubtitles-password"
            className="setting-field__input"
            value={value('password')}
            placeholder={t('settings.opensubtitles.notSet')}
            onChange={(event) => edit('password', event.target.value)}
            autoComplete="new-password"
            disabled={!data}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!data || saving !== null || draft.password === undefined}
          >
            {saveLabel('password')}
          </Button>
        </form>
      </SettingField>
    </SettingsSection>
  )
}

export default OpenSubtitlesSettingsPanel
