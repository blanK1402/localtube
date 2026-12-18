import { useState } from 'react'
import { ListVideo, Plus } from 'lucide-react'

import { useApiResource } from '../hooks/useApiResource'
import { useToast } from '../context/useToast'
import { usePreferences } from '../preferences/usePreferences'
import type { ChannelListItem } from '../types/channel'
import type { DownloadList } from '../types/downloadList'
import Button from './Button'
import ChannelAvatar from './ChannelAvatar'
import DownloadListDialog from './DownloadListDialog'
import EmptyState from './EmptyState'
import './DownloadListsPanel.css'

/** Avatars shown on a list's card before the rest are counted. */
const CARD_AVATARS = 5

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
