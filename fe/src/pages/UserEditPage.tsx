import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { UserRound } from 'lucide-react'
import Button from '../components/Button'
import ConfirmDialog from '../components/ConfirmDialog'
import PageColumn from '../components/PageColumn'
import PageHeader from '../components/PageHeader'
import StatusMessage from '../components/StatusMessage'
import UserAvatar from '../components/UserAvatar'
import { useUser } from '../context/useUser'
import { useApiResource } from '../hooks/useApiResource'
import { usePreferences } from '../preferences/usePreferences'
import { hasErrorCode } from '../services/api'
import { type User } from '../types/user'
import { roleLabel } from '../utils/roleLabel'

import { AccountSection } from './userEdit/AccountSection'

import './UserEditPage.css'
import NotFoundPage from './NotFoundPage'
import { useToast } from '../context/useToast'

function UserEditPage() {
  const { t } = usePreferences()
  const { userId: param } = useParams()
  const navigate = useNavigate()
  const { activeUser, deleteUser } = useUser()
  const id = Number(param)
  const valid = Number.isInteger(id) && id > 0
  const account = useApiResource<User>(valid ? `/users/${id}` : null)
  const toast = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const back = { to: '/users', label: t('users.back') }

  if (!valid || account.notFound) {
    return <NotFoundPage />
  }
  if (account.error) {
    return (
      <PageColumn className="user-edit">
        <PageHeader title={t('users.title')} icon={UserRound} back={back} />
        <StatusMessage error>{t('users.notFound')}</StatusMessage>
      </PageColumn>
    )
  }

  const user = account.data
  if (!user) {
    return (
      <PageColumn className="user-edit">
        <PageHeader title={t('users.title')} icon={UserRound} back={back} />
        <StatusMessage variant="note">{t('users.loading')}</StatusMessage>
      </PageColumn>
    )
  }

  const remove = async () => {
    setConfirmDelete(false)
    try {
      await deleteUser(user.id)
      navigate('/users', { replace: true })
      toast.success(t('users.deleted', { name: user.name }))
    } catch (caught) {
      const lastAdmin = hasErrorCode(caught, 'last_admin')
      toast.error(lastAdmin ? t('users.lastAdmin') : t('users.deleteFailed'))
    }
  }

  return (
    <PageColumn className="user-edit">
      <PageHeader title={user.name} icon={UserRound} back={back} />

      <header className="user-edit__bar">
        <UserAvatar name={user.name} avatar={user.avatar} size={64} />
        <div className="user-edit__bar-main">
          <h2 className="user-edit__bar-name">
            {user.name}
            {user.id === activeUser?.id && <span className="user-edit__chip user-edit__chip--accent">{t('users.you')}</span>}
          </h2>
          <ul className="user-edit__facts">
            <li className="user-edit__chip">{t(roleLabel(user.role))}</li>
            <li className="user-edit__chip">{user.has_password ? t('users.passwordSet') : t('users.noPassword')}</li>
          </ul>
        </div>
        <Button type="submit" form="user-account-form" variant="primary">
          {t('users.saveChanges')}
        </Button>
      </header>

      <div className="user-edit__grid">
        <AccountSection
          key={user.id}
          user={user}
          onSaved={() => {
            account.reload()
            toast.success(t('users.saved'))
          }}
        />
      </div>

      <section className="user-edit__danger" aria-labelledby="user-danger-title">
        <div className="user-edit__danger-text">
          <h2 id="user-danger-title" className="user-edit__danger-title">{t('users.dangerZone')}</h2>
          <p className="user-edit__danger-help">{t('users.dangerHelp')}</p>
        </div>
        <button type="button" className="user-edit__danger-button" onClick={() => setConfirmDelete(true)}>
          {t('users.deleteAccount')}
        </button>
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title={t('users.deleteTitle')}
        message={t('users.confirmDelete', { name: user.name })}
        confirmLabel={t('common.delete')}
        danger
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </PageColumn>
  )
}

export default UserEditPage
