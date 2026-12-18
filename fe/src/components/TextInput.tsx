import type { InputHTMLAttributes } from 'react'

import './TextInput.css'

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** The value is not valid: the field is marked with the danger color and `aria-invalid`. */
  invalid?: boolean
}

/** Text field of the app: the same height, colours and focus ring everywhere. */
function TextInput({ className, invalid, ...rest }: TextInputProps) {
  return (
    <input
      className={['text-input', className].filter(Boolean).join(' ')}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  )
}

export default TextInput
