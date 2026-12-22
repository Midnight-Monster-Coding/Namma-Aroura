import { useMemo, useRef, useState, type ReactNode } from 'react'
import { rankSearch } from '../../features/location/search'

const ROW = 58

/**
 * Searchable, virtualised list: only the visible rows are in the DOM, so a district with ~1,000 villages (or a state with
 * 100+ sub-districts) stays fast on a cheap phone. Rows are large tap targets.
 */
export function SearchList<T>({ items, keyOf, title, subtitle, badge, searchKeys, onPick, placeholder, emptyText, height = 288, ariaLabel }: {
  items: T[]
  keyOf: (x: T) => string | number
  title: (x: T) => string
  subtitle?: (x: T) => string
  badge?: (x: T) => ReactNode
  searchKeys: (x: T) => string[]
  onPick: (x: T) => void
  placeholder: string
  emptyText: string
  height?: number
  ariaLabel: string
}) {
  const [q, setQ] = useState('')
  const [top, setTop] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const filtered = useMemo(() => rankSearch(items, q, searchKeys, 5000), [items, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const start = Math.max(0, Math.floor(top / ROW) - 4)
  const end = Math.min(filtered.length, start + Math.ceil(height / ROW) + 10)
  return (
    <div className="search-list">
      <input type="search" value={q} placeholder={placeholder} aria-label={ariaLabel} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setTop(0); box.current?.scrollTo({ top: 0 }) }} />
      <div ref={box} role="listbox" aria-label={ariaLabel} className="sl-box" style={{ height: Math.min(height, Math.max(filtered.length, 1) * ROW) }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        {filtered.length === 0 ? <p className="muted" style={{ padding: 12 }}>{emptyText}</p> : (
          <div style={{ height: filtered.length * ROW, position: 'relative' }}>
            {filtered.slice(start, end).map((it, i) => (
              <button type="button" role="option" aria-selected={false} key={keyOf(it)} className="sl-row" style={{ top: (start + i) * ROW, height: ROW }} onClick={() => onPick(it)}>
                <span className="sl-title">{title(it)}</span>
                <span className="sl-sub">{subtitle?.(it)}{badge?.(it)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
