/** `admin` may do everything; `user` only watches. */
export type Role = 'admin' | 'user'

/** Shortest password an account can have. The API checks the same number. */
export const PASSWORD_MIN_LENGTH = 6

export interface User {
  id: number
  name: string
  /** URL or path of the profile picture. */
  avatar: string | null
  role: Role
  /** False for the accounts that existed before passwords: they set one at their first sign-in. */
  has_password: boolean
}

/** An account as the sign-in screen lists it: no role. */
export interface AccountSummary {
  id: number
  name: string
  avatar: string | null
  has_password: boolean
}

/** Fields an account can change. The name, role and password are for administrators. */
export interface UserChanges {
  name?: string
  avatar?: string | null
  role?: Role
  password?: string
}
