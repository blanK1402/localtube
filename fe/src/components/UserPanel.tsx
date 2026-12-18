import { useId } from 'react'
import { LogOut, X } from 'lucide-react'

import { useUser } from '../context/useUser'
import { usePreferences } from '../preferences/usePreferences'
import { roleLabel } from '../utils/roleLabel'
import IconButton from './IconButton'
import Modal from './Modal'
import PreferenceRows from './PreferenceRows'
import UserAvatar from './UserAvatar'
import './UserPanel.css'

interface UserPanelProps {
  onClose: () => void
}

/**
 * Accounts panel in the center of the screen, styled like YouTube's menus. It shows the current
 * account and a button to log out. Names, roles, passwords and pictures
 * are managed by an administrator on the Users page.
 */
function UserPanel({ onClose }: UserPanelProps) {
  const { t } = usePreferences()
  const { activeUser, signOut } = useUser()
  const titleId = useId()

  if (!activeUser) {
    return null
  }

  const logOut = () => {
    onClose()
    signOut()
  }

  return (
    <Modal open onClose={onClose} labelledBy={titleId} className="user-panel-modal">
      <div className="user-panel">
        <header className="user-panel__header">
          <UserAvatar name={activeUser.name} avatar={activeUser.avatar} size={48} />
          <div className="user-panel__who">
            <h2 id={titleId} className="user-panel__name">{activeUser.name}</h2>
            <span className="user-panel__role">
              {t(roleLabel(activeUser.role))}
            </span>
          </div>
          <IconButton label={t('accounts.close')} onClick={onClose}>
            <X size={22} strokeWidth={2} aria-hidden="true" />
          </IconButton>
        </header>

        <div className="user-panel__divider" />

        <div className="user-panel__preferences">
          <h3 className="user-panel__section-title">{t('settings.preferences.title')}</h3>
          <PreferenceRows />
        </div>

        <div className="user-panel__divider" />

        <button type="button" className="user-panel__item" onClick={logOut}>
          <LogOut size={24} strokeWidth={1.75} aria-hidden="true" />
          {t('accounts.logout')}
        </button>
      </div>
    </Modal>
  )
}

export default UserPanel
