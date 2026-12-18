import { useCallback, useEffect, useState } from 'react'

import { fetchProgress } from '../services/downloads'
import { usePolling } from './usePolling'

/** How often the downloads that are running are asked for. */
const POLL_MS = 5000

/** Whether a download is running now. Does not ask while `enabled` is false. */
export function useActiveDownloads(enabled: boolean): boolean {
  const [busy, setBusy] = useState(false)

  const check = useCallback(
    () =>
      fetchProgress()
        .then((running) => setBusy(running.length > 0))
        .catch(() => setBusy(false)),
    [],
  )

  useEffect(() => {
    if (enabled) {
      void check()
    }
  }, [enabled, check])
  usePolling(check, POLL_MS, enabled)

  return enabled && busy
}
