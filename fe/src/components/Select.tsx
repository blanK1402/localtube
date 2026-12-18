import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

import './Select.css'

export interface SelectOption<T extends string | number> {
  value: T
  label: string
}

interface SelectProps<T extends string | number> {
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  /** Accessible name of the control, since the trigger shows only the chosen label. */
  label: string
  disabled?: boolean
  className?: string
}

/**
 * Where the menu is drawn: in the open dialog or the full-screen box the trigger is in (both are drawn
 * above the page, so a menu in the page would stay behind them), else in the page.
 */
function menuHost(trigger: HTMLElement | null): Element {
  const dialog = trigger?.closest('dialog')
  if (dialog) {
    return dialog
  }
  const fullscreen = document.fullscreenElement
  return trigger && fullscreen?.contains(trigger) ? fullscreen : document.body
}

/**
 * Dropdown of the app, used in place of the browser's select so every choice looks the same. The menu
 * takes the theme of the place of its trigger (the player's menus are dark in both themes).
 */
function Select<T extends string | number>({ value, options, onChange, label, disabled = false, className }: SelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxRef = useRef<HTMLUListElement>(null)
  /** Where the menu is drawn: under the trigger, fixed to the screen, so no box it sits in can clip it. */
  const [menuBox, setMenuBox] = useState<{ top: number; left: number; width: number } | null>(null)
  const id = useId()

  const selectedIndex = options.findIndex((option) => option.value === value)
  const current = options[selectedIndex]
  const optionId = (index: number) => `${id}-option-${index}`

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      // The menu is drawn elsewhere in the page, so a press on it is not a press outside.
      if (!rootRef.current?.contains(target) && !listboxRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Keeps the menu under the trigger while the page scrolls or resizes.
  useEffect(() => {
    if (!open) {
      return
    }
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) {
        setMenuBox({ top: rect.bottom + 6, left: rect.left, width: rect.width })
      }
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      listboxRef.current?.focus()
    }
  }, [open])

  const openMenu = () => {
    setActive(Math.max(selectedIndex, 0))
    setOpen(true)
  }

  const choose = (index: number) => {
    onChange(options[index].value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      openMenu()
    }
  }

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = options.length - 1
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((index) => Math.min(index + 1, last))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((index) => Math.max(index - 1, 0))
        break
      case 'Home':
        event.preventDefault()
        setActive(0)
        break
      case 'End':
        event.preventDefault()
        setActive(last)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(active)
        break
      case 'Escape':
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  return (
    <div ref={rootRef} className={open ? `select select--open ${className ?? ''}`.trim() : `select ${className ?? ''}`.trim()}>
      <button
        ref={triggerRef}
        type="button"
        className="select__trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="select__value">{current?.label}</span>
        <ChevronDown size={16} strokeWidth={2} aria-hidden="true" className="select__chevron" />
      </button>

      {open && menuBox && createPortal(
        <ul
          ref={listboxRef}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={optionId(active)}
          className="select__menu"
          data-theme={triggerRef.current?.closest<HTMLElement>('[data-theme]')?.dataset.theme}
          style={{ top: menuBox.top, left: menuBox.left, minWidth: menuBox.width }}
          onKeyDown={handleListKeyDown}
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex
            const isActive = index === active
            return (
              <li
                key={String(option.value)}
                id={optionId(index)}
                role="option"
                aria-selected={isSelected}
                className={isActive ? 'select__option select__option--active' : 'select__option'}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                {isSelected && <Check size={16} strokeWidth={2.2} aria-hidden="true" />}
              </li>
            )
          })}
        </ul>,
        menuHost(triggerRef.current),
      )}
    </div>
  )
}

export default Select
