import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react'

import { usePreferences } from '../preferences/usePreferences'
import './SearchBar.css'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  /** Takes the focus when it appears (the phone's search opens on a tap). */
  autoFocus?: boolean
}

/** Keys that type into a field, so the "/" shortcut must not take them. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Search field of the header, styled like YouTube's: an input joined to a button with a magnifier icon. Where it searches is chosen in the home page filters. */
function SearchBar({ value, onChange, autoFocus = false }: SearchBarProps) {
  const { t } = usePreferences()
  const inputRef = useRef<HTMLInputElement>(null)

  // "/" moves to the search field from anywhere, as on YouTube.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) {
        return
      }
      if (isTyping(event.target) || document.querySelector('dialog[open]')) {
        return
      }
      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
  }

  // Escape clears the text first; with nothing typed, it leaves the field.
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') {
      return
    }
    event.preventDefault()
    if (value) {
      onChange('')
    } else {
      event.currentTarget.blur()
    }
  }

  return (
    <form className="search-bar" role="search" onSubmit={handleSubmit}>
      <input
        ref={inputRef}
        autoFocus={autoFocus}
        className="search-bar__input"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t('search.placeholder')}
        aria-label={t('search.label')}
        aria-keyshortcuts="/"
      />
      <button type="submit" className="search-bar__button" aria-label={t('search.label')}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
        </svg>
      </button>
    </form>
  )
}

export default SearchBar
