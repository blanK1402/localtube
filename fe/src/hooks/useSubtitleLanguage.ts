import type { Dispatch, SetStateAction } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import { defaultSubtitleLanguage, isSubtitleLanguage } from '../utils/subtitleLanguages'
import { usePersistedState } from './usePersistedState'

/**
 * The language the subtitles are looked up in: the last one chosen, kept on this device, and the
 * app's own language until one is chosen. Every view that searches subtitles reads it from here,
 * so they all start with the same language.
 */
export function useSubtitleLanguage(): [string, Dispatch<SetStateAction<string>>] {
  const { language } = usePreferences()
  return usePersistedState('subtitleLanguage', defaultSubtitleLanguage(language), isSubtitleLanguage)
}
