import type { ReactNode } from 'react'

import { useUser } from '../context/useUser'
import AccessDeniedPage from '../pages/AccessDeniedPage'

/** Shows an administrator screen only to administrators; any other account gets the 403 page. */
function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useUser()
  return isAdmin ? children : <AccessDeniedPage />
}

export default AdminRoute
