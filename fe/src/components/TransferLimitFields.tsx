import { useState, type FormEvent } from 'react'

import { useToast } from '../context/useToast'
import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'
import Select, { type SelectOption } from './Select'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import { SettingField } from './SettingsSection'

/** What the fields change, in the units the API takes: the workers as a count, the speed in KB/s (0: no limit). */
export interface TransferLimitChange {
  workers?: number
  speedLimit?: number
}

export interface TransferLimitFieldsProps {
  /** Prefix of the ids of the fields, one per panel. */
  idPrefix: string
  /** The saved number of workers and speed limit (KB/s); undefined while they load. */
  workers: number | undefined
  speedLimit: number | undefined
  /** Highest number of workers offered. */
  maxWorkers: number
  /** The texts of the panel: what its workers are (downloads, segments) and what its speed limit covers. */
  workersLabel: string
  workersHint: string
  speedHint: string
  /** Saves one change; a refusal throws an error whose message is shown. */
  onSave: (change: TransferLimitChange) => Promise<void>
}

const KB_PER_MB = 1024

/** The speed in KB/s as the text of the field, in MB/s: `2.5`, or empty for no limit. */
function speedText(kbps: number | undefined): string {
  if (!kbps) {
    return ''
  }
  return String(Math.round((kbps / KB_PER_MB) * 100) / 100)
}

/** The text of the field as KB/s; null when it is not a speed. Empty is no limit. */
function parseSpeed(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') {
    return 0
  }
  const megabytes = Number(trimmed)
  if (!Number.isFinite(megabytes) || megabytes < 0) {
    return null
  }
  return Math.round(megabytes * KB_PER_MB)
}

/**
 * Settings: how many things a download does at once (its workers) and how fast it may go. Shared by
 * the download panels, which only bring their texts and the way they save.
 */
function TransferLimitFields({
  idPrefix,
  workers,
  speedLimit,
  maxWorkers,
  workersLabel,
  workersHint,
  speedHint,
  onSave,
}: TransferLimitFieldsProps) {
  const { t } = usePreferences()
  const toast = useToast()
  const [workersDraft, setWorkersDraft] = useState<number | null>(null)
  const [speedDraft, setSpeedDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState<'workers' | 'speed' | null>(null)
  const [error, setError] = useState<{ field: 'workers' | 'speed'; text: string } | null>(null)

  const loaded = workers !== undefined && speedLimit !== undefined
  const workersValue = workersDraft ?? workers ?? 1
  const speedValue = speedDraft ?? speedText(speedLimit)
  const parsedSpeed = parseSpeed(speedValue)

  // The saved number is always offered, even when it is above the usual highest.
  const counts = [...new Set([...Array.from({ length: maxWorkers }, (_, index) => index + 1), ...(workers ? [workers] : [])])]
  const workerChoices: SelectOption<number>[] = counts.map((count) => ({ value: count, label: String(count) }))

  const save = async (field: 'workers' | 'speed', change: TransferLimitChange, done: () => void) => {
    setSaving(field)
    setError(null)
    try {
      await onSave(change)
      done()
      toast.success(t('settings.saved'))
    } catch (reason) {
      setError({ field, text: reason instanceof Error ? reason.message : t('settings.saveFailed') })
    } finally {
      setSaving(null)
    }
  }

  const saveWorkers = (event: FormEvent) => {
    event.preventDefault()
    void save('workers', { workers: workersValue }, () => setWorkersDraft(null))
  }

  const saveSpeed = (event: FormEvent) => {
    event.preventDefault()
    if (parsedSpeed === null) {
      setError({ field: 'speed', text: t('limits.speedInvalid') })
      return
    }
    void save('speed', { speedLimit: parsedSpeed }, () => setSpeedDraft(null))
  }

  const note = (field: 'workers' | 'speed') =>
    error?.field === field ? (
      <StatusMessage error role="alert">
        {error.text}
      </StatusMessage>
    ) : null

  return (
    <>
      <form onSubmit={saveWorkers}>
        <SettingField id={`${idPrefix}-workers`} label={workersLabel} hint={workersHint} message={note('workers')}>
          <div className="setting-field__select">
            <Select label={workersLabel} value={workersValue} options={workerChoices} onChange={setWorkersDraft} disabled={!loaded} />
          </div>
          <Button type="submit" variant="primary" disabled={!loaded || workersValue === workers} loading={saving === 'workers'}>
            {t('settings.save')}
          </Button>
        </SettingField>
      </form>

      <form onSubmit={saveSpeed}>
        <SettingField id={`${idPrefix}-speed`} label={t('limits.speed')} hint={speedHint} message={note('speed')}>
          <TextInput
            id={`${idPrefix}-speed`}
            className="setting-field__input"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.1}
            invalid={parsedSpeed === null}
            value={speedValue}
            onChange={(event) => {
              setSpeedDraft(event.target.value)
              setError(null)
            }}
            placeholder={t('limits.speedPlaceholder')}
            autoComplete="off"
            disabled={!loaded}
          />
          <span className="setting-field__unit">{t('limits.unit')}</span>
          <Button
            type="submit"
            variant="primary"
            disabled={!loaded || parsedSpeed === null || parsedSpeed === (speedLimit ?? 0)}
            loading={saving === 'speed'}
          >
            {t('settings.save')}
          </Button>
        </SettingField>
      </form>
    </>
  )
}

export default TransferLimitFields
