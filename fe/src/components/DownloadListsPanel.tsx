import { useState } from 'react'
import { ListVideo, Plus } from 'lucide-react'

import AutoDownloadBar from './AutoDownloadBar'
import Checkbox from './Checkbox'
import Select from './Select'
import { apiSend, errorReason } from '../services/api'

import { useApiResource } from '../hooks/useApiResource'
import { useToast } from '../context/useToast'
import { usePreferences } from '../preferences/usePreferences'
import type { ChannelListItem } from '../types/channel'
import type { AutoKind, DownloadList } from '../types/downloadList'
import Button from './Button'
import ChannelAvatar from './ChannelAvatar'
import DownloadListDialog from './DownloadListDialog'
import EmptyState from './EmptyState'
import './DownloadListsPanel.css'

/** Avatars shown on a list's card before the rest are counted. */
const CARD_AVATARS = 5
const KINDS: AutoKind[] = ['video', 'short', 'all']
const QUALITIES = [0, 144, 240, 360, 480, 720, 1080]

interface DownloadListsPanelProps {
  /** The stored channels, from which a list takes its channels. */
  channels: ChannelListItem[]
}

/**
 * Download lists: a card per list, with the avatars of its channels. A card, or the add button,
 * opens the dialog that creates or edits the list.
 */
function DownloadListsPanel({ channels }: DownloadListsPanelProps) {
  const { t } = usePreferences()
  const lists = useApiResource<DownloadList[]>('/download-lists')
  // null: the dialog is closed; 'new': it creates a list; otherwise the list it edits.
  const [editing, setEditing] = useState<DownloadList | 'new' | null>(null)
  const toast = useToast()
  // Changes when a list's auto download changes, so the bar above reads its state again.
  const [autoVersion, setAutoVersion] = useState(0)

  const setAuto = async (item: DownloadList, change: Partial<Pick<DownloadList, 'auto_download' | 'auto_kind' | 'auto_quality'>>) => {
    const next = { ...item, ...change }
    if (next.auto_download && next.channel_ids.length === 0) {
      toast.error(t('auto.emptyList'))
      return
    }
    try {
      const saved = await apiSend<DownloadList>(`/download-lists/${item.id}/auto`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: next.auto_download, kind: next.auto_kind, quality: next.auto_quality }),
      })
      lists.setData(all.map((list) => (list.id === saved.id ? saved : list)))
      setAutoVersion((version) => version + 1)
      if (change.auto_download !== undefined) {
        toast.success(t(saved.auto_download ? 'auto.turnedOn' : 'auto.turnedOff', { name: saved.name }))
      }
    } catch (error) {
      toast.error(errorReason(error) ?? t('auto.checkFailed'))
    }
  }

  const all = lists.data ?? []
  const channelsById = new Map(channels.map((channel) => [channel.id, channel]))
  const takenNames = (current: DownloadList | null) =>
    all.filter((item) => item.id !== current?.id).map((item) => item.name.toLowerCase())

  const done = (message: string) => {
    setEditing(null)
    toast.success(message)
    lists.reload()
  }

  return (
    <div className="lists">
      <AutoDownloadBar version={autoVersion} />
      <div className="lists__toolbar">
        <Button variant="primary" data-testid="list-new" onClick={() => setEditing('new')}>
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          {t('lists.addButton')}
        </Button>
      </div>

      {all.length === 0 ? (
        <EmptyState icon={ListVideo} title={t('lists.empty')} />
      ) : (
        <ul className="lists__grid" aria-label={t('channels.tabLists')}>
          {all.map((item) => {
            const members = item.channel_ids
              .map((id) => channelsById.get(id))
              .filter((channel): channel is ChannelListItem => channel !== undefined)
            const extra = members.length - CARD_AVATARS
            return (
              <li key={item.id}>
                <button type="button" className="lists__card" onClick={() => setEditing(item)}>
                  <span className="lists__avatars" aria-hidden="true">
                    {members.slice(0, CARD_AVATARS).map((channel) => (
                      <ChannelAvatar key={channel.id} channelId={channel.channel_id} name={channel.name} size={36} />
                    ))}
                    {extra > 0 && <span className="lists__more">+{extra}</span>}
                  </span>
                  <span className="lists__card-name">{item.name}</span>
                  <span className="lists__card-count">{t('lists.count', { count: item.channel_ids.length })}</span>
                </button>
                <div className={item.auto_download ? 'lists__auto lists__auto--on' : 'lists__auto'}>
                  <label className="lists__auto-toggle">
                    <Checkbox
                      checked={item.auto_download}
                      label={t('auto.toggle', { name: item.name })}
                      onChange={(event) => void setAuto(item, { auto_download: event.target.checked })}
                    />
                    <span>{t('auto.short')}</span>
                  </label>
                  {item.auto_download && (
                    <span className="lists__auto-options">
                      <Select
                        label={t('auto.kind')}
                        value={item.auto_kind}
                        options={KINDS.map((kind) => ({ value: kind, label: t(`auto.kind.${kind}`) }))}
                        onChange={(kind) => void setAuto(item, { auto_kind: kind })}
                      />
                      <Select
                        label={t('auto.quality')}
                        value={item.auto_quality ?? 0}
                        options={QUALITIES.map((height) => ({ value: height, label: height === 0 ? t('auto.defaultQuality') : `${height}p` }))}
                        onChange={(height) => void setAuto(item, { auto_quality: height === 0 ? null : height })}
                      />
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <DownloadListDialog
        open={editing !== null}
        list={editing === 'new' || editing === null ? null : editing}
        channels={channels}
        takenNames={takenNames(editing === 'new' || editing === null ? null : editing)}
        onClose={() => setEditing(null)}
        onDone={done}
      />
    </div>
  )
}

export default DownloadListsPanel
