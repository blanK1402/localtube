/** The sign-in token of the account, kept on this device. */

const TOKEN_KEY = 'authToken'

/** Fired on `window` when the server refuses the token (expired, revoked or the account is gone). */
export const SESSION_EXPIRED = 'session-expired'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

/** The header that signs a request in. Empty when nobody is signed in. */
export function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
