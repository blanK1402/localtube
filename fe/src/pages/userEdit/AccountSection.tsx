import { useState, type FormEvent } from 'react'
import AvatarField from '../../components/AvatarField'
import SegmentedControl from '../../components/SegmentedControl'
import StatusMessage from '../../components/StatusMessage'
import TextInput from '../../components/TextInput'
import { useActiveUser, useUser } from '../../context/useUser'
import { usePreferences } from '../../preferences/usePreferences'
import { hasErrorCode } from '../../services/api'
import { PASSWORD_MIN_LENGTH, type Role, type User } from '../../types/user'

import { Field } from './UserEditParts'
import { Panel } from './UserEditParts'

export function AccountSection({ user, onSaved }: { user: User; onSaved: () => void }) {
  const { t } = usePreferences()
  const { updateUser } = useUser()
  /** Nobody changes their own role: an administrator who demoted themselves would lose access. */
  const ownAccount = useActiveUser().id === user.id
  const [name, setName] = useState(user.name)
  const [avatar, setAvatar] = useState(user.avatar ?? '')
  const [role, setRole] = useState<Role>(user.role)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const roles = [
    { value: 'user' as const, label: t('users.roleUser') },
    { value: 'admin' as const, label: t('users.roleAdmin') },
  ]

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const trimmed = name.trim()
    if (!trimmed) {
      setError(t('accounts.nameEmpty'))
      return
    }
    if (password.length > 0 && password.length < PASSWORD_MIN_LENGTH) {
      setError(t('login.passwordShort'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await updateUser(user.id, {
        name: trimmed,
        avatar: avatar.trim() || null,
        // Sent only when it changes: saving a name or a password never rewrites the role.
        ...(!ownAccount && role !== user.role ? { role } : {}),
        ...(password ? { password } : {}),
      })
      setPassword('')
      onSaved()
    } catch (caught) {
      setError(hasErrorCode(caught, 'last_admin') ? t('users.lastAdmin') : t('users.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  // `display: contents` (CSS): the two cards are cells of the page's grid. The save button is in the page's bar.
  return (
    <form id="user-account-form" className="user-edit__account" onSubmit={save}>
      <Panel title={t('users.profile')}>
        <div className="user-edit__form">
          <Field id="user-name" label={t('accounts.nameLabel')}>
            <TextInput id="user-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={128} />
          </Field>
          <Field label={t('accounts.imageLabel')}>
            <AvatarField name={name} value={avatar} onChange={setAvatar} />
          </Field>
        </div>
      </Panel>

      <Panel title={t('users.access')}>
        <div className="user-edit__form">
          <Field label={t('users.roleLabel')} hint={ownAccount ? t('users.roleOwn') : t('users.roleHelp')}>
            <SegmentedControl<Role>
              variant="chips"
              className="user-edit__role"
              label={t('users.roleLabel')}
              options={roles}
              value={role}
              onChange={setRole}
              disabled={ownAccount}
            />
          </Field>
          <Field
            id="user-password"
            label={t('users.newPassword')}
            hint={user.has_password ? t('users.passwordKeep') : t('users.noPasswordYet')}
          >
            <TextInput
              id="user-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              maxLength={128}
              autoComplete="new-password"
            />
          </Field>
          {error && <StatusMessage error role="alert">{error}</StatusMessage>}
        </div>
      </Panel>
    </form>
  )
}
