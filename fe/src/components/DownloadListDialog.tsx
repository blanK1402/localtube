import { Check, Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import { apiFetch } from '../services/api'
import type { ChannelListItem } from '../types/channel'
import type { DownloadList } from '../types/downloadList'
import { usePersistedState } from '../hooks/usePersistedState'
import { useToggleSet } from '../hooks/useToggleSet'
import { categoryLabel } from '../utils/categoryLabel'
import { normalize } from '../utils/normalize'
import { oneOf } from '../utils/oneOf'
import Button from './Button'
import ChannelAvatar from './ChannelAvatar'
import Checkbox from './Checkbox'
import ConfirmDialog from './ConfirmDialog'
import Modal from './Modal'
import { ModalHead } from './ModalParts'
import { NoResults } from './EmptyState'
import SelectAll from './SelectAll'
import SortControl from './SortControl'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import SearchField from './SearchField'
import './DownloadsModule.css'
import './DownloadListDialog.css'

/** Longest name of a download list: the API's limit. */
const NAME_MAX = 64

/** The order of the channels by name: A to Z, or Z to A. */
type NameOrder = 'asc' | 'desc'
const NAME_ORDERS: NameOrder[] = ['asc', 'desc']

interface DownloadListDialogProps {
  open: boolean
  /** The list being edited; null to create one. */
  list: DownloadList | null
  /** Every stored channel, from which the list takes its channels. */
  channels: ChannelListItem[]
  /** The names of the other lists, lower-cased: a name can be used once. */
  takenNames: string[]
  onClose: () => void
  /** Called once the list is saved or deleted, so the page reads the lists again. */
  onDone: (message: string) => void
}

/** Whether a set of channel ids holds exactly the channels of a saved list. */
function sameIds(a: Set<number>, b: number[]): boolean {
  return a.size === b.length && b.every((id) => a.has(id))
}

/**
 * Dialog to create a download list or to edit one: its name, and the channels it holds. The
 * channels can be filtered by name, category and format; the name is edited here too.
 */
function DownloadListDialog(props: DownloadListDialogProps) {
  const { open, list, onClose } = props
  const titleId = useId()
  // The editor is mounted each time the dialog opens, so it starts from the saved list.
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} className="list-dialog">
      {open && <ListEditor key={list?.id ?? 'new'} titleId={titleId} {...props} />}
    </Modal>
  )
}

interface ListEditorProps extends DownloadListDialogProps {
  titleId: string
}

function ListEditor({ list, channels, takenNames, onClose, onDone, titleId }: ListEditorProps) {
  const { t } = usePreferences()
  const [name, setName] = useState(list?.name ?? '')
  const chosen = useToggleSet<number>(list?.channel_ids)
  const [nameFilter, setNameFilter] = useState('')
  const [order, setOrder] = usePersistedState<NameOrder>('listNameOrder', 'asc', oneOf(NAME_ORDERS))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const trimmed = name.trim()
  const nameTaken = takenNames.includes(trimmed.toLowerCase())
  const nameChanged = list !== null && trimmed !== list.name
  const channelsChanged = list === null ? chosen.set.size > 0 : !sameIds(chosen.set, list.channel_ids)
  const nameEmpty = name !== '' && trimmed === ''
  const needsChannel = list === null && trimmed !== '' && chosen.set.size === 0
  const canSave = !busy && trimmed !== '' && !nameTaken && (list === null || nameChanged || channelsChanged)

  const needle = normalize(nameFilter.trim())
  const direction = order === 'asc' ? 1 : -1
  const visible = channels
    .filter((channel) => normalize(channel.name).includes(needle))
    .sort((a, b) => direction * a.name.localeCompare(b.name))
  const visibleAllChosen = visible.length > 0 && visible.every((channel) => chosen.has(channel.id))

  const toggleVisible = () =>
    chosen.setMany(
      visible.map((channel) => channel.id),
      !visibleAllChosen,
    )

  const save = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!canSave) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      let id = list?.id
      if (list === null) {
        const created = await apiFetch<DownloadList>('/download-lists', {
          method: 'POST',
          body: JSON.stringify({ name: trimmed }),
        })
        id = created.id
      } else if (nameChanged) {
        await apiFetch(`/download-lists/${list.id}`, { method: 'PATCH', body: JSON.stringify({ name: trimmed }) })
      }
      if (channelsChanged && id !== undefined) {
        await apiFetch(`/download-lists/${id}/channels`, {
          method: 'PUT',
          body: JSON.stringify({ channel_ids: [...chosen.set] }),
        })
      }
      onDone(list === null ? t('lists.created') : t('lists.saved'))
    } catch {
      setError(t('lists.saveError'))
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!list) {
      return
    }
    setConfirmingDelete(false)
    setBusy(true)
    setError(null)
    try {
      await apiFetch(`/download-lists/${list.id}`, { method: 'DELETE' })
      onDone(t('lists.deleted'))
    } catch {
      setError(t('lists.saveError'))
      setBusy(false)
    }
  }

  return (
    <form className="modal__body list-dialog__body" onSubmit={save}>
      <ModalHead titleId={titleId} onClose={onClose}>
        {list === null ? t('lists.dialogNew') : t('lists.dialogEdit')}
      </ModalHead>

      <div className="list-dialog__name">
        <label className="downloads__label" htmlFor={`${titleId}-name`}>
          {t('lists.name')}
        </label>
        <TextInput
          id={`${titleId}-name`}
          value={name}
          maxLength={NAME_MAX}
          data-testid="list-name-input"
          invalid={nameTaken || nameEmpty}
          placeholder={t('lists.namePlaceholder')}
          autoComplete="off"
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
        {nameTaken && <span className="list-dialog__hint list-dialog__hint--error">{t('lists.nameTaken')}</span>}
        {nameEmpty && <span className="list-dialog__hint list-dialog__hint--error" data-testid="list-name-error">{t('validation.listNameEmpty')}</span>}
      </div>

      <div className="list-dialog__filters">
        <SearchField value={nameFilter} placeholder={t('channels.filterPlaceholder')} onChange={setNameFilter} />
        <SortControl
          value={{ key: 'name', direction: order }}
          fields={[{ key: 'name', label: t('sort.name') }]}
          label={t('lists.sortLabel')}
          directionLabels={{ asc: t('sort.ascending'), desc: t('sort.descending') }}
          onChange={(next) => setOrder(next.direction)}
        />
      </div>

      <div className="list-dialog__toolbar">
        <SelectAll
          label={t('channels.selectAll')}
          checked={visibleAllChosen}
          disabled={visible.length === 0}
          onChange={toggleVisible}
        />
        <span className="list-dialog__count">{t('lists.chosenOf', { chosen: chosen.set.size, total: channels.length })}</span>
      </div>

      {visible.length === 0 ? (
        <NoResults compact query={nameFilter} onClear={() => setNameFilter('')} />
      ) : (
        <ul className="list-dialog__channels" aria-label={t('lists.pickHint')}>
          {visible.map((channel) => {
            const on = chosen.has(channel.id)
            return (
              <li key={channel.id}>
                <label className={on ? 'list-dialog__row list-dialog__row--on' : 'list-dialog__row'} data-testid="list-channel">
                  <Checkbox checked={on} disabled={busy} onChange={() => chosen.toggle(channel.id)} label={channel.name} />
                  <ChannelAvatar channelId={channel.channel_id} name={channel.name} size={36} />
                  <span className="list-dialog__name-of-channel">{channel.name}</span>
                  <span className="list-dialog__tags">
                    {channel.category && <span className="list-dialog__tag">{categoryLabel(channel.category, t)}</span>}
                  </span>
                  {on && <Check size={16} strokeWidth={2.4} aria-hidden="true" className="list-dialog__mark" />}
                </label>
              </li>
            )
          })}
        </ul>
      )}

      {error && (
        <StatusMessage error role="alert">
          {error}
        </StatusMessage>
      )}
      {needsChannel && !error && <StatusMessage role="status" testId="list-needs-channel">{t('validation.listNeedsChannel')}</StatusMessage>}

      <footer className="list-dialog__foot">
        {list !== null && (
          <Button variant="danger" disabled={busy} onClick={() => setConfirmingDelete(true)}>
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
            {t('lists.delete')}
          </Button>
        )}
        <span className="list-dialog__spacer" />
        <Button onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" variant="primary" data-testid="list-save" disabled={!canSave} loading={busy}>
          {list === null ? t('lists.create') : t('lists.saveList')}
        </Button>
      </footer>

      <ConfirmDialog
        open={confirmingDelete}
        title={t('lists.delete')}
        message={list ? t('lists.deleteConfirm', { name: list.name }) : ''}
        confirmLabel={t('lists.delete')}
        danger
        onConfirm={remove}
        onCancel={() => setConfirmingDelete(false)}
      />
    </form>
  )
}

export default DownloadListDialog
