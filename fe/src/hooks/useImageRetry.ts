import { useState } from 'react'

/** Pause before each new attempt, in milliseconds. */
const RETRY_DELAY_MS = 2000
/** Attempts made after the first failure. */
const MAX_RETRIES = 5

/** Source of an image that tries again when it fails. */
export function useImageRetry(src: string) {
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)

  const onError = () => {
    if (attempt >= MAX_RETRIES) {
      setFailed(true)
      return
    }
    window.setTimeout(() => setAttempt((value) => value + 1), RETRY_DELAY_MS)
  }

  return { src: attempt === 0 ? src : `${src}?retry=${attempt}`, failed, onError }
}
