import { useToast } from '../context/useToast'
import type { MessageKey } from '../i18n'
import { usePreferences } from '../preferences/usePreferences'

/**
 * Runs an action and tells how it went with a toast: `failedMessage` when it fails, and the text
 * given as `done` (if any) when it works.
 */
export function useRunAction(failedMessage: MessageKey) {
  const { t } = usePreferences()
  const toast = useToast()

  return async (action: () => Promise<unknown>, done?: string) => {
    try {
      await action()
      if (done) toast.success(done)
    } catch {
      toast.error(t(failedMessage))
    }
  }
}
