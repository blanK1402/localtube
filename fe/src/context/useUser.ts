import { createContext, useContext } from 'react'

import type { AccountSummary, User, UserChanges } from '../types/user'

export interface NewUser {
  name: string
  avatar: string | null
  password: string
  role: User['role']
}

export interface UserContextValue {
  /** False until the saved session and the list of accounts have been read. */
  ready: boolean
  /** Every account, for the sign-in screen. */
  accounts: AccountSummary[]
  /** The last read of the accounts failed (the list is then the last one known, maybe empty). */
  accountsError: boolean
  /** The signed-in account, or null on the sign-in screen. */
  activeUser: User | null
  /** The signed-in account is an administrator: it may do everything. */
  isAdmin: boolean
  /** Signs in to an account with its password. Rejects with the reason from the API. */
  signIn: (userId: number, password: string) => Promise<void>
  /** Leaves the signed-in account and goes back to the sign-in screen. */
  signOut: () => void
  /** Gives a password to an account that has none, and signs it in. */
  setInitialPassword: (userId: number, password: string) => Promise<void>
  /** Creates an account of its own, the user role, with its password, and signs it in. */
  signUp: (name: string, password: string) => Promise<void>
  /** Creates the first account, an administrator, and signs it in. Only when there are no accounts. */
  setupFirstAccount: (name: string, password: string) => Promise<void>
  /** Changes an account. A user changes only its own picture. */
  updateUser: (id: number, changes: UserChanges) => Promise<void>
  /** Administrators only. */
  createUser: (user: NewUser) => Promise<void>
  /** Administrators only. */
  deleteUser: (id: number) => Promise<void>
  /** Reloads the list of accounts for the sign-in screen. */
  refreshAccounts: () => Promise<void>
}

export const UserContext = createContext<UserContextValue | null>(null)

export function useUser() {
  const context = useContext(UserContext)
  if (!context) {
    throw new Error('useUser must be used inside UserProvider')
  }
  return context
}

/** The active account. */
export function useActiveUser(): User {
  const { activeUser } = useUser()
  if (!activeUser) {
    throw new Error('useActiveUser must be rendered while an account is active')
  }
  return activeUser
}
