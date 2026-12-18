import type { ReactNode } from 'react'

import { useUser } from '../context/useUser'
import LoginPage from '../pages/LoginPage'

interface AccountGateProps {
  children: ReactNode
}

/** Lets the app through only with an active account. */
function AccountGate({ children }: AccountGateProps) {
  const { ready, activeUser } = useUser()

  if (!ready) {
    return null
  }
  if (!activeUser) {
    return <LoginPage />
  }
  return children
}

export default AccountGate
