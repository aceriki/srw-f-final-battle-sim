import { useMemo, useState } from 'react'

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

export function SearchSelect({ label, value, options, onChange, placeholder }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options.slice(0, 80)
    return options
      .filter((option) => `${option.label} ${option.meta ?? ''}`.toLowerCase().includes(q))
      .slice(0, 80)
  }, [options, query])

  return (
    <label className="field search-select">
      <span>{label}</span>
      <button type="button" className="select-trigger" onClick={() => setOpen((prev) => !prev)}>
        <strong>{selected?.label ?? '未选择'}</strong>
        <em>{selected?.meta ?? placeholder ?? '搜索并选择'}</em>
      </button>
      {open && (
        <div className="select-menu">
          <input
            autoFocus
            value={query}
            placeholder={placeholder ?? '输入名称 / 系列'}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="select-list">
            {filtered.map((option) => (
              <button
                type="button"
                key={option.id}
                className={option.id === value ? 'active' : ''}
                onClick={() => {
                  onChange(option.id)
                  setOpen(false)
                  setQuery('')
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
    </label>
  )
}
