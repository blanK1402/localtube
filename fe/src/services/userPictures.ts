import { apiSend } from './api'

/** Picture types the API keeps as an account picture, and its largest size (as `asset_service`). */
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024

/** Why a file cannot be an account picture, as a code of the API; null when it can. */
export function pictureFileProblem(file: File): 'picture_file_not_picture' | 'picture_too_large' | null {
  if (!PICTURE_TYPES.includes(file.type)) return 'picture_file_not_picture'
  if (file.size > MAX_PICTURE_BYTES) return 'picture_too_large'
  return null
}

/** Sends a picture chosen in the browser (a phone's gallery or camera too) and returns the address
 * the account keeps. The API checks its type by its content and its size again. */
export async function uploadPicture(file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file)
  const result = await apiSend<{ avatar: string }>('/users/picture-upload', { method: 'POST', body })
  return result.avatar
}
