import { useEffect, useId, useMemo, useRef, useState } from 'react'

export interface SearchOption {
  id: string
  label: string
  meta?: string
}

interface Props {
  label: string
  value: string
  options: SearchOption[]
  onChange: (id: string) => void
  placeholder?: string
}

/**
 * Searchable dropdown used for unit (机体) and pilot (机师) selection.
 *
 * Important mobile/desktop behaviors:
 * - Root is a <div>, not a <label>. A wrapping <label> can re-activate the
 *   trigger after an option tap on Android Chrome, immediately reopening the menu.
 * - Options use onMouseDown preventDefault so the option does not steal focus
 *   from the search input before click (avoids keyboard-dismiss click loss).
 *   Scroll uses touch/pointer move on .select-list, not mousedown, so lists still scroll.
 * - Closing blurs the search input so the soft keyboard dismisses and focus
 *   cannot bounce the menu back open.
 */
export function SearchSelect({ label, value, options, onChange, placeholder }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const selected = options.find((option) => option.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options.slice(0, 80)
    return options
      .filter((option) => `${option.label} ${option.meta ?? ''}`.toLowerCase().includes(q))
      .slice(0, 80)
  }, [options, query])

  const close = () => {
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
  }

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        setQuery('')
        inputRef.current?.blur()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
  }, [open])

  return (
    <div className="field search-select" ref={rootRef}>
      <span id={labelId}>{label}</span>
      <button
        type="button"
        className="select-trigger"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${label}: ${selected?.label ?? '未选择'}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <strong>{selected?.label ?? '未选择'}</strong>
        <em>{selected?.meta ?? placeholder ?? '搜索并选择'}</em>
      </button>
      {open && (
        <div className="select-menu" role="listbox" aria-labelledby={labelId}>
          <input
            ref={inputRef}
            value={query}
            placeholder={placeholder ?? '输入名称 / 系列'}
            aria-label={placeholder ?? '输入名称 / 系列'}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                close()
              }
            }}
          />
          <div className="select-list">
            {filtered.map((option) => (
              <button
                type="button"
                key={option.id}
                role="option"
                aria-selected={option.id === value}
                className={option.id === value ? 'active' : ''}
                onMouseDown={(event) => {
                  // Keep the search input focused through mouse selection so the
                  // click is not lost when the keyboard/viewport would otherwise
                  // shift. Touch scrolling must not call preventDefault here.
                  event.preventDefault()
                }}
                onClick={() => {
                  onChange(option.id)
                  close()
                }}
              >
                <strong>{option.label}</strong>
                {option.meta && <em>{option.meta}</em>}
              </button>
            ))}
            {filtered.length === 0 && <p className="muted">没有匹配项</p>}
          </div>
        </div>
      )}
    </div>
  )
}
