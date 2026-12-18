import { useState } from 'react'
import { createPortal } from 'react-dom'

import { useActiveUser } from '../context/useUser'
import { usePreferences } from '../preferences/usePreferences'
import UserAvatar from './UserAvatar'
import UserPanel from './UserPanel'
import './UserSelector.css'

/** Current account on the right of the header. */
function UserSelector() {
  const { t } = usePreferences()
  const activeUser = useActiveUser()
  const [open, setOpen] = useState(false)

  return (
    <div className="user-selector">
      <button
        type="button"
        className="user-selector__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('app.account', { name: activeUser.name })}
        onClick={() => setOpen(true)}
      >
        <UserAvatar name={activeUser.name} avatar={activeUser.avatar} size={40} />
      </button>

      {open && createPortal(<UserPanel onClose={() => setOpen(false)} />, document.body)}
    </div>
  )
}

export default UserSelector
