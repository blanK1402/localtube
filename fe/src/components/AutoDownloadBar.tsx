import { RefreshCw, Radar } from 'lucide-react'
import { useState } from 'react'

import { useToast } from '../context/useToast'
import { useApiResource } from '../hooks/useApiResource'
import { usePreferences } from '../preferences/usePreferences'
import { apiSend, errorReason } from '../services/api'
import type { AutoDownloadRun, AutoDownloadStatus } from '../types/downloadList'
import Button from './Button'
import Select from './Select'
import './AutoDownloadBar.css'

const INTERVALS = [15, 30, 60, 120, 360, 720]

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/**
 * The server's watcher of new uploads, above the download lists: what it watches, its last and next
 * look, how often it looks, and a button to look now. `version` changes when a list is turned on or off.
 */
function AutoDownloadBar({ version }: { version: number }) {
  const { t } = usePreferences()
  const toast = useToast()
  const status = useApiResource<AutoDownloadStatus>(`/download-lists/auto?v=${version}`)
  const [checking, setChecking] = useState(false)
  const data = status.data

  const checkNow = async () => {
    setChecking(true)
    try {
      const run = await apiSend<AutoDownloadRun>('/download-lists/auto/check', { method: 'POST' })
      if (run.channels > 0 && run.errors === run.channels) toast.error(t('auto.noInternet'))
      else toast.success(run.queued > 0 ? t('auto.queued', { count: run.queued }) : t('auto.nothingNew'))
    } catch (error) {
      toast.error(errorReason(error) ?? t('auto.checkFailed'))
    } finally {
      setChecking(false)
      status.reload()
    }
  }

  const changeInterval = async (minutes: number) => {
    try {
      status.setData(
        await apiSend<AutoDownloadStatus>('/download-lists/auto/settings', {
          method: 'PUT',
          body: JSON.stringify({ interval_minutes: minutes }),
        }),
      )
    } catch (error) {
      toast.error(errorReason(error) ?? t('auto.checkFailed'))
    }
  }

  if (!data) return null
  const last = data.last_run
  const active = data.lists > 0
  return (
    <section className={active ? 'auto-bar auto-bar--on' : 'auto-bar'} aria-label={t('auto.title')}>
      <Radar className="auto-bar__icon" size={22} strokeWidth={1.8} aria-hidden="true" />
      <div className="auto-bar__text">
        <strong>{active ? t('auto.watching', { channels: data.channels, lists: data.lists }) : t('auto.off')}</strong>
        <span>
          {last
            ? t('auto.lastRun', { time: clock(last.finished_at), count: last.queued })
            : active
              ? t('auto.noRunYet')
              : t('auto.howTo')}
          {active && data.next_run_at ? ` · ${t('auto.nextRun', { time: clock(data.next_run_at) })}` : ''}
        </span>
      </div>
      <Select
        label={t('auto.interval')}
        value={data.interval_minutes}
        options={INTERVALS.map((minutes) => ({
          value: minutes,
          label: minutes < 60 ? t('auto.everyMinutes', { count: minutes }) : t('auto.everyHours', { count: minutes / 60 }),
        }))}
        onChange={(minutes) => void changeInterval(minutes)}
      />
      <Button onClick={() => void checkNow()} disabled={!active || checking || data.running}>
        <RefreshCw size={16} strokeWidth={2} aria-hidden="true" className={checking || data.running ? 'auto-bar__spin' : undefined} />
        {t('auto.checkNow')}
      </Button>
    </section>
  )
}

export default AutoDownloadBar
