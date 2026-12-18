import { useId, useState } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import { invalidChannelReferences } from '../utils/validation'
import { VIDEO_COUNT_OPTIONS } from '../utils/videoCounts'
import Button from './Button'
import Modal from './Modal'
import { ModalHead } from './ModalParts'
import Select from './Select'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import './AddChannelsDialog.css'

interface AddChannelsDialogProps {
  open: boolean
  /** The ids or URLs typed, separated by commas or spaces. */
  draft: string
  onDraftChange: (value: string) => void
  /** How many channels the text names: shown, so the user knows what will be added. */
  count: number
  /** Videos per channel to sync when they are added. */
  limit: number
  onLimitChange: (limit: number) => void
  /** A sync is running: the confirm button waits for it. */
  busy: boolean
  /** The last add failed: the dialog stays open and says so. */
  failed?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Asks only how many videos of each new channel to sync, then adds them. */
function AddChannelsDialog({
  open,
  draft,
  onDraftChange,
  count,
  limit,
  onLimitChange,
  busy,
  failed = false,
  onConfirm,
  onClose,
}: AddChannelsDialogProps) {
  const { t } = usePreferences()
  const titleId = useId()
  const inputId = useId()
  const [problem, setProblem] = useState<string | null>(null)

  const close = () => {
    setProblem(null)
    onClose()
  }

  return (
    <Modal open={open} onClose={close} labelledBy={titleId} size="md" className="add-channels modal--open-menu">
      <form
        className="modal__body"
        onSubmit={(event) => {
          event.preventDefault()
          if (busy || count === 0) {
            return
          }
          const unknown = invalidChannelReferences(draft.split(/[\s,]+/).filter(Boolean))
          if (unknown.length > 0) {
            setProblem(t('validation.channelReferences', { items: unknown.join(', ') }))
            return
          }
          onConfirm()
        }}
      >
        <ModalHead titleId={titleId} onClose={close}>
          {t('channels.addTitle')}
        </ModalHead>

        <div className="add-channels__field">
          <label htmlFor={inputId} className="add-channels__label">
            {t('channels.addLabel')}
          </label>
          {/* Several ids or URLs can be typed or pasted, separated by commas or spaces. */}
          <TextInput
            id={inputId}
            data-testid="add-channels-input"
            value={draft}
            placeholder={t('channels.placeholder')}
            autoComplete="off"
            disabled={busy}
            invalid={problem !== null}
            onChange={(event) => {
              setProblem(null)
              onDraftChange(event.target.value)
            }}
          />
          {failed && !problem && !busy && (
            <StatusMessage error role="alert">
              {t('channels.actionError')}
            </StatusMessage>
          )}
          {problem && (
            <StatusMessage error role="alert" testId="add-channels-error">
              {problem}
            </StatusMessage>
          )}
        </div>

        <div className="add-channels__foot">
          <div className="add-channels__limit">
            <span>{t('channels.addLimit')}</span>
            <Select value={limit} options={VIDEO_COUNT_OPTIONS} onChange={onLimitChange} label={t('channels.addLimit')} />
          </div>

          <div className="modal__actions add-channels__actions">
            <Button size="lg" onClick={close} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button size="lg" type="submit" variant="primary" data-testid="add-channels-submit" disabled={busy || count === 0} loading={busy}>
              {t('channels.add')}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export default AddChannelsDialog
