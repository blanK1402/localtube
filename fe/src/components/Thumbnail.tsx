import { useState, type ReactNode } from 'react'

import { useImageRetry } from '../hooks/useImageRetry'
import './Thumbnail.css'

interface ThumbnailProps {
  src: string
  alt: string
  /** Class of the image. */
  className: string
  /** Shown instead of the image when every attempt failed. */
  placeholder?: ReactNode
}

/** Thumbnail that retries while it is still being cached, and fades in once it has loaded instead of appearing all at once. */
function Thumbnail({ src, alt, className, placeholder }: ThumbnailProps) {
  const image = useImageRetry(src)
  const [loaded, setLoaded] = useState(false)

  if (image.failed) {
    return placeholder ?? <span className={`${className} thumbnail-placeholder`} />
  }

  return (
    <img
      className={`${className} thumbnail-fade${loaded ? ' is-loaded' : ''}`}
      src={image.src}
      alt={alt}
      loading="lazy"
      onLoad={() => setLoaded(true)}
      onError={image.onError}
    />
  )
}

export default Thumbnail
