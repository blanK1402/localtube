import Select from './Select'
import { SUBTITLE_LANGUAGES } from '../utils/subtitleLanguages'

interface SubtitleLanguageSelectProps {
  value: string
  onChange: (code: string) => void
  /** Accessible name of the choice. */
  label: string
  disabled?: boolean
  className?: string
}

const OPTIONS = SUBTITLE_LANGUAGES.map((language) => ({ value: language.code, label: language.label }))

/** The choice of a subtitle language, from the list every view shares (`SUBTITLE_LANGUAGES`), in the app's dropdown. */
function SubtitleLanguageSelect({ value, onChange, label, disabled, className }: SubtitleLanguageSelectProps) {
  return <Select value={value} options={OPTIONS} onChange={onChange} label={label} disabled={disabled} className={className} />
}

export default SubtitleLanguageSelect
