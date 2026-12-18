import { currentLanguage, type Language } from '../i18n'
import { authHeaders, getToken, SESSION_EXPIRED, setToken } from './session'

export const API_BASE = '/api/v1'

export { authHeaders }

interface ErrorBody {
  detail?: unknown
  code?: unknown
  messages?: unknown
}

/** The reason of a refused request in the user's language: the API sends it in both, else its English `detail`, else the status. */
function describeError(status: number, body: ErrorBody | null): string {
  const messages = body?.messages as Partial<Record<Language, unknown>> | undefined
  const own = messages?.[currentLanguage()]
  if (typeof own === 'string' && own) {
    return own
  }
  return typeof body?.detail === 'string' ? body.detail : `HTTP ${status}`
}

/** The reason the API gave for a refused request, short enough for a message box; null for any other failure. */
export function errorReason(error: unknown): string | null {
  if (!(error instanceof ApiError) || !error.message) {
    return null
  }
  return error.message.length > 220 ? `${error.message.slice(0, 217)}...` : error.message
}

/** A request the API refused. `status` is the HTTP status, so a page can tell a missing item (404). `message` is the reason, translated. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  /** Seconds the API asks to wait before trying again (its `Retry-After` header), or null. */
  readonly retryAfter: number | null

  constructor(status: number, body: ErrorBody | null = null, retryAfter: string | null = null) {
    super(describeError(status, body))
    this.name = 'ApiError'
    this.status = status
    this.code = typeof body?.code === 'string' ? body.code : null
    const seconds = Number(retryAfter)
    this.retryAfter = retryAfter !== null && Number.isFinite(seconds) && seconds > 0 ? seconds : null
  }
}

/** Whether an error from a request has this code of the API, whatever the language of its message. */
export function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof ApiError && error.code === code
}

/** Whether an error from a request is the API saying the item does not exist. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/** The headers of a request: JSON, unless the body is a form with a file, whose type and boundary
 * the browser sets itself. */
function requestHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers)
  for (const [key, value] of Object.entries(authHeaders())) {
    if (!headers.has(key)) headers.set(key, value)
  }
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return headers
}

/** Sends a request to the API, signed in when an account is, and returns the response. */
async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: requestHeaders(init) })
  if (!response.ok) {
    expireIfRefused(response)
    throw new ApiError(response.status, await response.json().catch(() => null), response.headers.get('Retry-After'))
  }
  return response
}

/** Sends a request to the API and returns the parsed JSON body. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiRequest(path, init)
  return response.json() as Promise<T>
}

/**
 * Sends a change (PUT, POST, PATCH, DELETE) and returns the parsed body. A refused request throws
 * with the reason the API gives, so the form can show it.
 */
export async function apiSend<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: requestHeaders(init) })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    expireIfRefused(response)
    throw new ApiError(response.status, data as ErrorBody | null, response.headers.get('Retry-After'))
  }
  return data as T
}

/**
 * A 401 on a request that carried a token means the session is over: the token is dropped and the
 * app is told, so it shows the sign-in again. Wrong passwords (no token sent) are left alone.
 */
function expireIfRefused(response: Response): void {
  if (response.status === 401 && getToken()) {
    setToken(null)
    window.dispatchEvent(new Event(SESSION_EXPIRED))
  }
}
