import { Search } from 'lucide-react'
import type { InputHTMLAttributes, KeyboardEvent } from 'react'

import './SearchField.css'

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'className'> {
  value: string
  onChange: (value: string) => void
  /** Also the field's name for screen readers, unless `aria-label` is given. */
  placeholder: string
  /** Class of the wrapper, to size it in its row. */
  className?: string
}

/**
 * The search field of a page or a dialog: a magnifier inside a pill, whose border turns to the accent
 * colour on focus, as the header's search does. Escape clears the text.
 */
function SearchField({ value, onChange, placeholder, className, onKeyDown, ...rest }: SearchFieldProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (event.key === 'Escape' && value && !event.defaultPrevented) {
      event.preventDefault()
      event.stopPropagation()
      onChange('')
    }
  }

  return (
    <div className={['search-field', className].filter(Boolean).join(' ')}>
      <Search size={16} strokeWidth={2} aria-hidden="true" className="search-field__icon" />
      <input
        className="search-field__input"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
        {...rest}
      />
    </div>
  )
}

export default SearchField
