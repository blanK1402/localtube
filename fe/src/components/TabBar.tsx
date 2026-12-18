import { useRef } from 'react'

import { useWheelScroll } from '../hooks/useWheelScroll'
import './TabBar.css'

export interface TabItem<T extends string> {
  id: T
  label: string
  /** Number in a pill after the label. */
  count?: number
}

interface TabBarProps<T extends string> {
  tabs: TabItem<T>[]
  value: T
  onChange: (id: T) => void
  /** Prefix of the ids, so each tab and its panel can point to each other. */
  idPrefix: string
}

/** Row of tabs with an underline under the chosen one and a count pill on each. */
function TabBar<T extends string>({ tabs, value, onChange, idPrefix }: TabBarProps<T>) {
  const bar = useRef<HTMLDivElement>(null)
  useWheelScroll(bar)
  return (
    <div className="tab-bar" role="tablist" ref={bar}>
      {tabs.map((item) => {
        const selected = item.id === value
        return (
          <button
            key={item.id}
            id={`${idPrefix}-tab-${item.id}`}
            data-testid={`${idPrefix}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            className={selected ? 'tab-bar__tab tab-bar__tab--active' : 'tab-bar__tab'}
            onClick={() => onChange(item.id)}
          >
            <span>{item.label}</span>
            {item.count !== undefined && <span className="tab-bar__count">{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default TabBar
