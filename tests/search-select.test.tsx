/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { SearchSelect, type SearchOption } from '../src/ui/SearchSelect'

const OPTIONS: SearchOption[] = [
  { id: 'u1', label: 'νガンダム', meta: '味方 · ガンダム' },
  { id: 'u2', label: 'サザビー', meta: '敌方 · ガンダム' },
  { id: 'u3', label: 'エヴァ初号機', meta: '味方 · エヴァ' },
]

function Harness({
  initial = 'u1',
  options = OPTIONS,
}: {
  initial?: string
  options?: SearchOption[]
}) {
  const [value, setValue] = useState(initial)
  return (
    <div>
      <SearchSelect label="机体" value={value} options={options} onChange={setValue} placeholder="搜索机体" />
      <button type="button">页面其他区域</button>
      <div data-testid="current-value">{value}</div>
    </div>
  )
}

function trigger(name = 'νガンダム') {
  return screen.getByRole('button', { name: `机体: ${name}` })
}

afterEach(() => {
  cleanup()
})

describe('SearchSelect', () => {
  it('selects an option and closes the dropdown', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(trigger())
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(screen.getByRole('option', { name: /サザビー/ }))

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByTestId('current-value').textContent).toBe('u2')
    expect(trigger('サザビー')).toBeTruthy()
  })

  it('does not reopen after selection even if a wrapping label would have re-activated the trigger', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      // Regression guard: historical bug wrapped the control in <label>, which on
      // Android Chrome could synthesize a second activation on the trigger.
      <label>
        <SearchSelect label="机体" value="u1" options={OPTIONS} onChange={onChange} />
      </label>,
    )

    await user.click(trigger())
    await user.click(screen.getByRole('option', { name: /サザビー/ }))

    expect(onChange).toHaveBeenCalledWith('u2')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes when clicking outside', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(trigger())
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: '页面其他区域' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('toggles closed when the trigger is clicked again', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const button = trigger()
    await user.click(button)
    expect(screen.getByRole('listbox')).toBeTruthy()

    await user.click(button)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes on Escape and clears the search query', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(trigger())
    const listbox = screen.getByRole('listbox')
    const input = within(listbox).getByRole('textbox')
    await user.type(input, 'サザ')
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(trigger())
    expect(within(screen.getByRole('listbox')).getByRole('textbox')).toHaveProperty('value', '')
  })

  it('filters options from the search input', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(trigger())
    await user.type(within(screen.getByRole('listbox')).getByRole('textbox'), 'エヴァ')

    expect(screen.getByRole('option', { name: /エヴァ初号機/ })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /サザビー/ })).toBeNull()
  })
})
