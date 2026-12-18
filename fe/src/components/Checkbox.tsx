import type { ChangeEvent } from 'react'

import './Checkbox.css'

interface CheckboxProps {
  checked: boolean
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  /** Accessible name, since the box has no text of its own. */
  label: string
  disabled?: boolean
  /** The box sits on a picture: it gets a dark backing so it reads on any image. */
  overPicture?: boolean
}

/** Square check of the lists and forms. */
function Checkbox({ checked, onChange, label, disabled = false, overPicture = false }: CheckboxProps) {
  return (
    <input
      className={overPicture ? 'checkbox checkbox--over' : 'checkbox'}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onChange={onChange}
    />
  )
}

export default Checkbox
