import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { apiFetch, apiSend } from '../services/api'
import { getToken, SESSION_EXPIRED, setToken } from '../services/session'
import type { AccountSummary, User, UserChanges } from '../types/user'
import { UserContext, type NewUser, type UserContextValue } from './useUser'

interface AuthResponse {
  token: string
  user: User
}

/** The accounts, the signed-in one, and the actions that sign in, sign up and manage accounts. */
export function UserProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<AccountSummary[]>([])
  const [activeUser, setActiveUser] = useState<User | null>(null)
  const [accountsError, setAccountsError] = useState(false)
  const [ready, setReady] = useState(false)

  // A failure keeps the accounts already known: an empty list would pass for a first start.
  const refreshAccounts = useCallback(async () => {
    try {
      setAccounts(await apiFetch<AccountSummary[]>('/auth/accounts'))
      setAccountsError(false)
    } catch {
      setAccountsError(true)
    }
  }, [])

  /** Keeps the token and the account of a successful sign-in. */
  const signedIn = (auth: AuthResponse) => {
    setToken(auth.token)
    setActiveUser(auth.user)
    void refreshAccounts()
  }

  useEffect(() => {
    const start = async () => {
      await refreshAccounts()
      if (getToken()) {
        try {
          setActiveUser(await apiFetch<User>('/auth/me'))
        } catch {
          setToken(null)
        }
      }
    }
    void start().finally(() => setReady(true))
  }, [refreshAccounts])

  // The server refused the token: back to the sign-in screen.
  useEffect(() => {
    const expired = () => {
      setActiveUser(null)
      void refreshAccounts()
    }
    window.addEventListener(SESSION_EXPIRED, expired)
    return () => window.removeEventListener(SESSION_EXPIRED, expired)
  }, [refreshAccounts])

  /** Leaves the signed-in account: the sign-in screen comes back, with every account to choose. */
  const signOut = () => {
    setToken(null)
    setActiveUser(null)
    void refreshAccounts()
  }

  /** Signs in with the password. */
  const signIn = async (userId: number, password: string) => {
    signedIn(
      await apiSend<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, password }),
      }),
    )
  }

  const setInitialPassword = async (userId: number, password: string) => {
    signedIn(
      await apiSend<AuthResponse>('/auth/set-password', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, password }),
      }),
    )
  }

  /** Creates an account of its own (the user role) with its password, and signs it in. */
  const signUp = async (name: string, password: string) => {
    signedIn(
      await apiSend<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, password }),
      }),
    )
  }

  const setupFirstAccount = async (name: string, password: string) => {
    signedIn(
      await apiSend<AuthResponse>('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ name, password }),
      }),
    )
  }

  const updateUser = async (id: number, changes: UserChanges) => {
    const updated = await apiSend<User>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    })
    if (activeUser?.id === id) {
      setActiveUser(updated)
    }
    await refreshAccounts()
  }

  const createUser = async (user: NewUser) => {
    await apiSend<User>('/users', { method: 'POST', body: JSON.stringify(user) })
    await refreshAccounts()
  }

  const deleteUser = async (id: number) => {
    await apiSend<{ message: string }>(`/users/${id}`, { method: 'DELETE' })
    if (activeUser?.id === id) {
      setToken(null)
      setActiveUser(null)
    }
    await refreshAccounts()
  }

  const value: UserContextValue = {
    ready,
    accounts,
    accountsError,
    activeUser,
    isAdmin: activeUser?.role === 'admin',
    signIn,
    signOut,
    setInitialPassword,
    setupFirstAccount,
    signUp,
    updateUser,
    createUser,
    deleteUser,
    refreshAccounts,
  }

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}
