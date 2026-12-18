import { CheckSquare } from 'lucide-react'

import { usePreferences } from '../preferences/usePreferences'
import Button from './Button'

/** Turns on the select mode of a list (see `useSelectMode`). */
function SelectButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const { t } = usePreferences()
  return (
    <Button onClick={onClick} disabled={disabled}>
      <CheckSquare size={16} strokeWidth={2} aria-hidden="true" />
      {t('selection.start')}
    </Button>
  )
}

export default SelectButton
