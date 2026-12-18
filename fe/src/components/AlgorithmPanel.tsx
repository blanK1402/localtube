import { useState, type FormEvent, type ReactNode } from 'react'

import { useApiResource } from '../hooks/useApiResource'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'
import { ALGORITHM_PATH, saveAlgorithmParameter, type Algorithm, type AlgorithmName } from '../services/algorithm'
import Button from './Button'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import { SettingField, SettingsSection } from './SettingsSection'
import { useToast } from '../context/useToast'

interface ParameterSpec {
  name: AlgorithmName
  label: MessageKey
  hint: MessageKey
  /** Empty means automatic: only the new-channel rates can be cleared. */
  clearable: boolean
  step: number
  min: number
  max: number
}

/** The parameters, in the order of the page. Limits match the API. */
const PARAMETERS: ParameterSpec[] = [
  { name: 'weight_follow', label: 'algorithm.weightFollow', hint: 'algorithm.weightFollowHint', clearable: false, step: 0.1, min: 0, max: 10 },
  { name: 'weight_watched_seconds', label: 'algorithm.weightWatchedSeconds', hint: 'algorithm.weightWatchedSecondsHint', clearable: false, step: 0.1, min: 0, max: 10 },
  { name: 'weight_like', label: 'algorithm.weightLike', hint: 'algorithm.weightLikeHint', clearable: false, step: 0.1, min: 0, max: 10 },
  { name: 'weight_dislike', label: 'algorithm.weightDislike', hint: 'algorithm.weightDislikeHint', clearable: false, step: 0.1, min: 0, max: 10 },
  { name: 'watched_max', label: 'algorithm.watchedMax', hint: 'algorithm.watchedMaxHint', clearable: false, step: 0.1, min: 0.1, max: 10 },
  { name: 'watched_saturation', label: 'algorithm.watchedSaturation', hint: 'algorithm.watchedSaturationHint', clearable: false, step: 0.1, min: 0.1, max: 100 },
  { name: 'new_channel_rate_video', label: 'algorithm.newChannelVideo', hint: 'algorithm.newChannelHint', clearable: true, step: 0.01, min: 0, max: 1 },
  { name: 'new_channel_rate_short', label: 'algorithm.newChannelShort', hint: 'algorithm.newChannelHint', clearable: true, step: 0.01, min: 0, max: 1 },
]

interface ParameterFieldProps {
  spec: ParameterSpec
  value: number | null
  /** What the automatic value is right now, shown as the placeholder of a cleared field. */
  automatic?: number
  onSaved: (algorithm: Algorithm) => void
}

/** One parameter: its input, and its own Save button. */
function ParameterField({ spec, value, automatic, onSaved }: ParameterFieldProps) {
  const { t } = usePreferences()
  const toast = useToast()
  const saved = value === null ? '' : String(value)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const text = draft ?? saved

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = text.trim()
    let next: number | null
    if (trimmed === '') {
      if (!spec.clearable) {
        setNote({ ok: false, text: t('algorithm.required') })
        return
      }
      next = null
    } else {
      next = Number(trimmed.replace(',', '.'))
      if (!Number.isFinite(next)) {
        setNote({ ok: false, text: t('algorithm.notANumber') })
        return
      }
    }
    setSaving(true)
    setNote(null)
    try {
      onSaved(await saveAlgorithmParameter(spec.name, next))
      setDraft(null)
      toast.success(t('settings.saved'))
    } catch (reason) {
      setNote({ ok: false, text: reason instanceof Error ? reason.message : t('settings.saveFailed') })
    } finally {
      setSaving(false)
    }
  }

  const message: ReactNode = note && (
    <StatusMessage error={!note.ok} role={note.ok ? 'status' : 'alert'} testId={`algorithm-${spec.name}-message`}>
      {note.text}
    </StatusMessage>
  )

  return (
    <form onSubmit={save}>
      <SettingField id={`algorithm-${spec.name}`} label={t(spec.label)} hint={t(spec.hint)} message={message}>
        <TextInput
          id={`algorithm-${spec.name}`}
          data-testid={`algorithm-${spec.name}-input`}
          className="setting-field__input"
          type="number"
          inputMode="decimal"
          step={spec.step}
          min={spec.min}
          max={spec.max}
          value={text}
          placeholder={automatic !== undefined ? t('algorithm.automatic', { value: automatic.toFixed(3) }) : undefined}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="primary" data-testid={`algorithm-${spec.name}-save`} disabled={saving || text.trim() === saved}>
          {t('settings.save')}
        </Button>
      </SettingField>
    </form>
  )
}

/** Settings: the parameters of the rate algorithm, and the rate of a channel with no data yet. */
function AlgorithmPanel() {
  const { t } = usePreferences()
  const algorithm = useApiResource<Algorithm>(ALGORITHM_PATH)
  const data = algorithm.data

  return (
    <SettingsSection
      id="settings-algorithm"
      title={t('settings.algorithm.title')}
      description={t('settings.algorithm.description')}
    >
      {algorithm.error && <StatusMessage error>{t('settings.algorithm.loadFailed')}</StatusMessage>}
      {!data && !algorithm.error && <StatusMessage role="status">{t('settings.algorithm.loading')}</StatusMessage>}

      {data &&
        PARAMETERS.map((spec) => {
          const automatic =
            spec.name === 'new_channel_rate_video'
              ? data.new_channel_rate_video_effective
              : spec.name === 'new_channel_rate_short'
                ? data.new_channel_rate_short_effective
                : undefined
          return (
            <ParameterField
              key={`${spec.name}`}
              spec={spec}
              value={data[spec.name]}
              automatic={automatic}
              onSaved={algorithm.setData}
            />
          )
        })}
    </SettingsSection>
  )
}

export default AlgorithmPanel
