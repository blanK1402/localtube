import type { ChangeEvent } from 'react'

import Checkbox from './Checkbox'
import './SelectAll.css'

interface SelectAllProps {
  /** Text before the box, such as "Select all". */
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
}

/** Checkbox that chooses every item of a list, with its text before it. */
function SelectAll({ label, checked, disabled = false, onChange }: SelectAllProps) {
  return (
    <label className="select-all">
      <span>{label}</span>
      <Checkbox checked={checked} disabled={disabled} label={label} onChange={onChange} />
    </label>
  )
}

export default SelectAll
