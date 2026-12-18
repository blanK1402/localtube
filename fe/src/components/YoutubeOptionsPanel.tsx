import { useState, type FormEvent, type ReactNode } from 'react'

import { useApiResource } from '../hooks/useApiResource'
import { usePreferences } from '../preferences/usePreferences'
import { DOWNLOAD_OPTIONS_PATH, saveDownloadOptions, type DownloadOptions } from '../services/downloadOptions'
import { cookiesBrowserError } from '../utils/validation'
import Button from './Button'
import Select, { type SelectOption } from './Select'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import { SettingField, SettingsSection } from './SettingsSection'
import { useToast } from '../context/useToast'

interface Note {
  ok: boolean
  text: string
}

function noteFor(note: Note | null, testId?: string): ReactNode {
  if (!note) return null
  return (
    <StatusMessage error={!note.ok} role={note.ok ? 'status' : 'alert'} testId={testId}>
      {note.text}
    </StatusMessage>
  )
}

/** Heights offered for the default quality. The API takes any height from 144 to 1080. */
const QUALITY_CHOICES = [144, 240, 360, 480, 720, 1080]

/**
 * Settings: the YouTube downloads. The browser whose cookies yt-dlp uses (for videos that ask for a
 * login), and the quality a download gets when the request does not name one.
 */
function YoutubeOptionsPanel() {
  const { t } = usePreferences()
  const toast = useToast()
  const options = useApiResource<DownloadOptions>(DOWNLOAD_OPTIONS_PATH)
  const [cookieDraft, setCookieDraft] = useState<string | null>(null)
  const [savingCookies, setSavingCookies] = useState(false)
  const [cookieNote, setCookieNote] = useState<Note | null>(null)
  const [qualityDraft, setQualityDraft] = useState<number | null>(null)
  const [savingQuality, setSavingQuality] = useState(false)
  const [qualityNote, setQualityNote] = useState<Note | null>(null)

  const saved = options.data
  const cookieValue = cookieDraft ?? saved?.cookies_from_browser ?? ''
  const qualityValue = qualityDraft ?? saved?.default_quality ?? QUALITY_CHOICES[QUALITY_CHOICES.length - 1]

  // The saved quality is always offered, even when it is not one of the usual heights.
  const qualities = saved
    ? [...new Set([...QUALITY_CHOICES, saved.default_quality])].sort((a, b) => a - b)
    : QUALITY_CHOICES
  const qualityChoices: SelectOption<number>[] = qualities.map((height) => ({ value: height, label: `${height}p` }))

  const saveCookies = async (event: FormEvent) => {
    event.preventDefault()
    const problem = cookiesBrowserError(cookieValue, t)
    if (problem) {
      setCookieNote({ ok: false, text: problem })
      return
    }
    setSavingCookies(true)
    setCookieNote(null)
    try {
      const trimmed = cookieValue.trim()
      options.setData(await saveDownloadOptions({ cookies_from_browser: trimmed || null }))
      setCookieDraft(null)
      toast.success(t('settings.saved'))
    } catch (reason) {
      setCookieNote({ ok: false, text: reason instanceof Error ? reason.message : t('settings.saveFailed') })
    } finally {
      setSavingCookies(false)
    }
  }

  const saveQuality = async (event: FormEvent) => {
    event.preventDefault()
    setSavingQuality(true)
    setQualityNote(null)
    try {
      options.setData(await saveDownloadOptions({ default_quality: qualityValue }))
      setQualityDraft(null)
      toast.success(t('settings.saved'))
    } catch (reason) {
      setQualityNote({ ok: false, text: reason instanceof Error ? reason.message : t('settings.saveFailed') })
    } finally {
      setSavingQuality(false)
    }
  }

  return (
    <SettingsSection
      id="settings-youtube"
      title={t('settings.youtube.title')}
      description={t('settings.youtube.description')}
    >
      {options.error && <StatusMessage error>{t('settings.youtube.loadFailed')}</StatusMessage>}

      <form onSubmit={saveCookies}>
        <SettingField
          id="setting-cookies"
          label={t('settings.youtube.cookies')}
          hint={t('settings.youtube.cookiesHint')}
          message={noteFor(cookieNote, 'youtube-cookies-message')}
        >
          <TextInput
            id="setting-cookies"
            data-testid="youtube-cookies-input"
            className="setting-field__input"
            invalid={cookieNote !== null && !cookieNote.ok}
            value={cookieValue}
            onChange={(event) => {
              setCookieDraft(event.target.value)
              setCookieNote(null)
            }}
            placeholder={t('settings.youtube.cookiesPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            disabled={!saved}
          />
          <Button
            type="submit"
            variant="primary"
            data-testid="youtube-cookies-save"
            disabled={!saved || savingCookies || cookieValue.trim() === (saved?.cookies_from_browser ?? '')}
          >
            {t('settings.save')}
          </Button>
        </SettingField>
      </form>

      <form onSubmit={saveQuality}>
        <SettingField
          id="setting-default-quality"
          label={t('settings.youtube.quality')}
          hint={t('settings.youtube.qualityHint')}
          message={noteFor(qualityNote)}
        >
          <div className="setting-field__select">
            <Select
              label={t('settings.youtube.quality')}
              value={qualityValue}
              options={qualityChoices}
              onChange={setQualityDraft}
              disabled={!saved}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={!saved || savingQuality || qualityValue === (saved?.default_quality ?? -1)}
          >
            {t('settings.save')}
          </Button>
        </SettingField>
      </form>
    </SettingsSection>
  )
}

export default YoutubeOptionsPanel
