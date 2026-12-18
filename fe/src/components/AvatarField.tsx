import { ImageUp } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import { errorReason } from '../services/api'
import { PICTURE_TYPES, pictureFileProblem, uploadPicture } from '../services/userPictures'
import { formatBytes } from '../utils/formatBytes'
import Button from './Button'
import StatusMessage from './StatusMessage'
import TextInput from './TextInput'
import UserAvatar from './UserAvatar'
import './AvatarField.css'

interface AvatarFieldProps {
  /** Name of the account, for the default picture when there is none. */
  name: string
  /** The picture: an address, or a path already under /cache. Empty for the default picture. */
  value: string
  onChange: (value: string) => void
}

/** A picture chosen in the browser, shown before it is sent. */
interface Preview {
  file: File
  url: string
}

/**
 * Picture of an account: a preview, the address typed by hand, and a picture chosen on the device
 * (a phone's gallery or camera too), checked here by type and size and shown before it is sent.
 */
function AvatarField({ name, value, onChange }: AvatarFieldProps) {
  const { t, language } = usePreferences()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The address of a preview holds the file in memory: it is freed once the preview goes.
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview.url)
  }, [preview])

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Cleared, so choosing the same file again is still a change.
    event.target.value = ''
    if (!file) return
    const problem = pictureFileProblem(file)
    if (problem) {
      setPreview(null)
      setError(problem === 'picture_too_large' ? t('accounts.uploadTooLarge') : t('accounts.uploadNotPicture'))
      return
    }
    setError(null)
    setPreview({ file, url: URL.createObjectURL(file) })
  }

  const confirm = async () => {
    if (!preview) return
    setUploading(true)
    setError(null)
    try {
      onChange(await uploadPicture(preview.file))
      setPreview(null)
    } catch (reason) {
      setError(errorReason(reason) ?? t('accounts.pictureFailed'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="avatar-field">
      <div className="avatar-field__current">
        <UserAvatar name={name || '?'} avatar={preview?.url ?? (value.trim() || null)} size={56} />
        <div className="avatar-field__inputs">
          <TextInput
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={t('accounts.imagePlaceholder')}
            maxLength={512}
            aria-label={t('accounts.imageLabel')}
            disabled={preview !== null}
          />
          {!preview && (
            <button type="button" className="avatar-field__pick" onClick={() => fileRef.current?.click()}>
              <ImageUp size={16} aria-hidden="true" />
              {t('accounts.choosePicture')}
            </button>
          )}
          <input
            ref={fileRef}
            className="avatar-field__file"
            type="file"
            accept={PICTURE_TYPES.join(',')}
            onChange={choose}
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>
      </div>

      {preview && (
        <div className="avatar-field__preview" role="group" aria-label={t('accounts.uploadPreview')}>
          <p className="avatar-field__preview-text">
            {t('accounts.uploadPreviewText', {
              name: preview.file.name,
              size: formatBytes(preview.file.size, language),
            })}
          </p>
          <div className="avatar-field__preview-actions">
            <Button variant="primary" onClick={() => void confirm()} loading={uploading}>
              {t('accounts.uploadUse')}
            </Button>
            <Button onClick={() => setPreview(null)} disabled={uploading}>
              {t('accounts.uploadCancel')}
            </Button>
          </div>
        </div>
      )}

      {error && (
        <StatusMessage error role="alert">
          {error}
        </StatusMessage>
      )}
    </div>
  )
}

export default AvatarField
