import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { Pencil, Plus, ShieldCheck, Trash2, Users } from 'lucide-react'
import { useNavigate } from 'react-router'

import AvatarField from '../components/AvatarField'
import Button from '../components/Button'
import StatusMessage from '../components/StatusMessage'
import ConfirmDialog from '../components/ConfirmDialog'
import IconButton from '../components/IconButton'
import Modal from '../components/Modal'
import { ModalActions, ModalHead } from '../components/ModalParts'
import PageColumn from '../components/PageColumn'
import PageHeader from '../components/PageHeader'
import Select from '../components/Select'
import UserAvatar from '../components/UserAvatar'
import { useUser } from '../context/useUser'
import { usePreferences } from '../preferences/usePreferences'
import { apiFetch, hasErrorCode } from '../services/api'
import { PASSWORD_MIN_LENGTH, type Role, type User } from '../types/user'
import { roleLabel } from '../utils/roleLabel'
import { useToast } from '../context/useToast'
import './UsersPage.css'

/** Form to add an account. Editing an account has its own page (`/users/:userId`). */
function NewAccountDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = usePreferences()
  const { createUser } = useUser()
  const toast = useToast()
  const titleId = useId()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('')
  const [role, setRole] = useState<Role>('user')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const roles = [
    { value: 'user' as const, label: t('users.roleUser') },
    { value: 'admin' as const, label: t('users.roleAdmin') },
  ]

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError(t('accounts.nameEmpty'))
      return
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t('login.passwordShort'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await createUser({ name: trimmed, avatar: avatar.trim() || null, password, role })
      toast.success(t('users.created', { name: trimmed }))
      onSaved()
    } catch (caught) {
      const lastAdmin = hasErrorCode(caught, 'last_admin')
      setError(lastAdmin ? t('users.lastAdmin') : t('users.saveFailed'))
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} labelledBy={titleId} size="md">
      <form className="modal__body" onSubmit={save}>
        <ModalHead titleId={titleId}>{t('users.add')}</ModalHead>

        <label className="users-dialog__field">
          <span>{t('accounts.nameLabel')}</span>
          <input data-testid="user-name-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={128} autoFocus />
        </label>

        <div className="users-dialog__field">
          <span>{t('accounts.imageLabel')}</span>
          <AvatarField name={name} value={avatar} onChange={setAvatar} />
        </div>

        <div className="users-dialog__field">
          <span>{t('users.roleLabel')}</span>
          <Select value={role} options={roles} onChange={setRole} label={t('users.roleLabel')} />
          <small className="users-dialog__hint">{t('users.roleHelp')}</small>
        </div>

        <label className="users-dialog__field">
          <span>{t('login.passwordLabel')}</span>
          <input
            type="password"
            data-testid="user-password-input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>

        {error && <StatusMessage error role="alert" testId="user-error">{error}</StatusMessage>}

        <ModalActions>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" data-testid="user-submit" disabled={busy}>{t('common.save')}</Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

/** Accounts: who exists, their role and their state. Editing one opens its page. Administrators only. */
function UsersPage() {
  const { t } = usePreferences()
  const { activeUser, deleteUser } = useUser()
  const navigate = useNavigate()
  const [users, setUsers] = useState<User[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<User | null>(null)
  const toast = useToast()

  const load = useCallback(async () => {
    try {
      setUsers(await apiFetch<User[]>('/users?limit=500'))
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const confirmDelete = async () => {
    const user = pendingDelete
    setPendingDelete(null)
    if (!user) {
      return
    }
    try {
      await deleteUser(user.id)
      toast.success(t('users.deleted', { name: user.name }))
      await load()
    } catch (caught) {
      const lastAdmin = hasErrorCode(caught, 'last_admin')
      toast.error(lastAdmin ? t('users.lastAdmin') : t('users.deleteFailed'))
    }
  }

  return (
    <PageColumn>
      <PageHeader
        title={t('users.title')}
        icon={Users}
        subtitle={t('users.subtitle')}
        action={
          <Button variant="primary" data-testid="users-add" onClick={() => setAdding(true)}>
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            {t('users.add')}
          </Button>
        }
      />

      {loadFailed && <StatusMessage error role="alert">{t('users.loadFailed')}</StatusMessage>}

      <ul className="users-page__list">
        {users.map((user) => (
          <li key={user.id} className="users-page__row">
            <UserAvatar name={user.name} avatar={user.avatar} size={44} />
            <div className="users-page__info">
              <span className="users-page__name">
                {user.name}
                {user.id === activeUser?.id && <span className="users-page__you">{t('users.you')}</span>}
              </span>
              <span className="users-page__meta">
                {user.role === 'admin' && <ShieldCheck size={14} aria-hidden="true" />}
                {t(roleLabel(user.role))}
                {!user.has_password && (
                  <>
                    {' · '}
                    {t('users.noPassword')}
                  </>
                )}
              </span>
            </div>
            <div className="users-page__actions">
              <IconButton label={t('users.editLabel', { name: user.name })} onClick={() => navigate(`/users/${user.id}`)}>
                <Pencil size={18} strokeWidth={2} aria-hidden="true" />
              </IconButton>
              <IconButton
                label={t('users.deleteLabel', { name: user.name })}
                danger
                onClick={() => setPendingDelete(user)}
              >
                <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
              </IconButton>
            </div>
          </li>
        ))}
      </ul>

      {adding && (
        <NewAccountDialog
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            void load()
          }}
        />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('users.deleteTitle')}
        message={pendingDelete ? t('users.confirmDelete', { name: pendingDelete.name }) : ''}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </PageColumn>
  )
}

export default UsersPage
