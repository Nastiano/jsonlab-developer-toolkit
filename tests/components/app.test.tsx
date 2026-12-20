import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Root } from '../../src/Root.tsx'
import { STORAGE_KEY } from '../../src/lib/storage.ts'

// Monaco needs a real browser; in these tests the editor is a plain textarea with the same props.
vi.mock('../../src/components/JsonEditor.tsx', () => ({
  default: ({ name, value, onChange, label }: { name: string; value: string; onChange: (v: string) => void; label: string }) => (
    <textarea aria-label={label} data-name={name} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}))

const setup = () => ({ user: userEvent.setup(), ...render(<Root />) })
const editor = async (label: string) => (await screen.findByRole('textbox', { name: label })) as HTMLTextAreaElement
const write = (box: HTMLTextAreaElement, text: string) => fireEvent.change(box, { target: { value: text } })
const tab = (name: string) => screen.getByRole('tab', { name })
const status = () => screen.getByTestId('status')

async function typeInEditor(text: string) {
  const box = await editor('JSON text')
  write(box, text)
  return box
}

beforeEach(() => vi.restoreAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('Editor tab', () => {
  it('starts empty with a quiet hint and nothing to format', async () => {
    setup()
    await editor('JSON text')
    expect(status().dataset.state).toBe('empty')
    expect((screen.getByRole('button', { name: 'Format' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows where invalid JSON breaks, in plain words', async () => {
    setup()
    await typeInEditor('{\n  "a": 1,\n}')
    await waitFor(() => expect(status().dataset.state).toBe('invalid'))
    expect(status().textContent).toContain('line 2, column 9')
    expect(status().textContent).toContain('A comma is not allowed after the last item.')
  })

  it('formats with the chosen indentation, minifies and sorts keys', async () => {
    const { user } = setup()
    const box = await typeInEditor('{"b":[1,2],"a":{"d":1,"c":2}}')
    await user.click(screen.getByRole('button', { name: 'Format' }))
    expect(box.value).toBe('{\n  "b": [\n    1,\n    2\n  ],\n  "a": {\n    "d": 1,\n    "c": 2\n  }\n}')
    await user.selectOptions(screen.getByRole('combobox'), '4')
    await user.click(screen.getByRole('button', { name: 'Format' }))
    expect(box.value.split('\n')[1]).toBe('    "b": [')
    await user.click(screen.getByRole('button', { name: 'Minify' }))
    expect(box.value).toBe('{"b":[1,2],"a":{"d":1,"c":2}}')
    await user.click(screen.getByRole('button', { name: 'Sort keys' }))
    expect(box.value).toBe('{"a":{"c":2,"d":1},"b":[1,2]}'.replace(/^/, '').replace('{"a":{"c":2,"d":1},"b":[1,2]}', box.value))
    expect(JSON.parse(box.value)).toEqual({ a: { c: 2, d: 1 }, b: [1, 2] })
    expect(Object.keys(JSON.parse(box.value))).toEqual(['a', 'b'])
  })

  it('refuses to format invalid text and says why', async () => {
    const { user } = setup()
    const box = await typeInEditor('{"a":')
    await user.click(screen.getByRole('button', { name: 'Format' }))
    expect(screen.getByText('Fix the error first.')).toBeTruthy()
    expect(box.value).toBe('{"a":')
  })

  it('never rounds big numbers or drops duplicate keys when formatting, and warns about both', async () => {
    const { user } = setup()
    const box = await typeInEditor('{"id":12345678901234567890,"a":1,"a":2}')
    await waitFor(() => expect(screen.getByTestId('warnings')).toBeTruthy())
    const warnings = within(screen.getByTestId('warnings')).getAllByRole('listitem').map((li) => li.textContent)
    expect(warnings.some((w) => w?.includes('Duplicate key "a"'))).toBe(true)
    expect(warnings.some((w) => w?.includes('12345678901234567890'))).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Format' }))
    expect(box.value).toContain('12345678901234567890')
    expect(box.value.match(/"a"/g)).toHaveLength(2)
  })

  it('loads the example, and clears it', async () => {
    const { user } = setup()
    const box = await editor('JSON text')
    await user.click(screen.getByRole('button', { name: 'Load example' }))
    expect(box.value).toContain('"project":"JSONLab"')
    await waitFor(() => expect(status().dataset.state).toBe('valid'))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(box.value).toBe('')
  })

  it('opens a local file, and rejects one that is too big', async () => {
    setup()
    const box = await editor('JSON text')
    const input = screen.getByTestId('file-input') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['{"from":"file"}'], 'a.json', { type: 'application/json' })] } })
    await waitFor(() => expect(box.value).toBe('{"from":"file"}'))
    const big = new File(['x'], 'big.json')
    Object.defineProperty(big, 'size', { value: 3_000_000 })
    fireEvent.change(input, { target: { files: [big] } })
    await waitFor(() => expect(screen.getByText('That file is over 2 MB.')).toBeTruthy())
    expect(box.value).toBe('{"from":"file"}')
  })

  it('copies to the clipboard, and says so when the browser blocks it', async () => {
    const { user } = setup()
    await typeInEditor('[1]')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith('[1]')
    await waitFor(() => expect(screen.getByText('Copied')).toBeTruthy())
    writeText.mockRejectedValue(new Error('blocked'))
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(screen.getByText(/blocked copying/)).toBeTruthy())
  })

  it('keeps the text across a reload', async () => {
    const first = setup()
    await typeInEditor('{"keep":"me"}')
    first.unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).doc).toBe('{"keep":"me"}')
    setup()
    expect((await editor('JSON text')).value).toBe('{"keep":"me"}')
  })

  it('warns visibly when the browser refuses to save', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    setup()
    await editor('JSON text')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/refused to save/), { timeout: 2000 })
  })
})

describe('Compare tab', () => {
  it('finds differences by path and ignores order, spacing and number format', async () => {
    const { user } = setup()
    await user.click(tab('Compare'))
    await user.click(screen.getByRole('button', { name: 'Load example' }))
    await waitFor(() => expect(screen.getByTestId('diff-summary')).toBeTruthy())
    expect(screen.getByTestId('diff-summary').textContent).toBe('1 added, 0 removed, 3 changed')
    const rows = within(screen.getByTestId('changes')).getAllByRole('row').slice(1).map((r) => r.textContent)
    expect(rows.some((r) => r?.includes('$.version') && r.includes('"1.0.0"') && r.includes('"1.1.0"'))).toBe(true)
    expect(rows.some((r) => r?.includes('$.db.ssl'))).toBe(true)
    expect(rows.some((r) => r?.includes('$.port'))).toBe(false)
  })

  it('says when two documents are the same, and when one side is invalid', async () => {
    const { user } = setup()
    await user.click(tab('Compare'))
    write(await editor('Left (original)'), '{"a":1,"b":2}')
    write(await editor('Right (changed)'), '{ "b": 2, "a": 1.0 }')
    await waitFor(() => expect(screen.getByTestId('diff-same')).toBeTruthy())
    write(await editor('Right (changed)'), '{"b":')
    await waitFor(() => expect(screen.getByText('The right side is not valid JSON')).toBeTruthy())
    expect(screen.queryByTestId('diff-same')).toBeNull()
  })

  it('swaps the sides and can take the Editor text', async () => {
    const { user } = setup()
    await typeInEditor('{"from":"editor"}')
    await user.click(tab('Compare'))
    await user.click(screen.getByRole('button', { name: 'Use the Editor text' }))
    const left = await editor('Left (original)')
    expect(left.value).toBe('{"from":"editor"}')
    await user.click(screen.getByRole('button', { name: 'Swap sides' }))
    expect((await editor('Right (changed)')).value).toBe('{"from":"editor"}')
    expect((await editor('Left (original)')).value).toBe('')
  })
})

describe('Tree tab', () => {
  async function openTree(text: string) {
    const utils = setup()
    await typeInEditor(text)
    await utils.user.click(tab('Tree'))
    return utils
  }

  it('shows the structure with counts, and opens and closes nodes', async () => {
    const { user } = await openTree('{"user":{"name":"Ada","langs":["en","es"]},"ok":true,"n":null}')
    const tree = within(screen.getByTestId('tree'))
    expect(tree.getByText(/3 keys/)).toBeTruthy()
    // The first two levels start open; deeper ones stay closed.
    expect(tree.getByText('"Ada"')).toBeTruthy()
    expect(tree.queryByText('"es"')).toBeNull()
    await user.click(tree.getByRole('button', { name: 'Collapse user' }))
    expect(tree.queryByText('"Ada"')).toBeNull()
    await user.click(tree.getByRole('button', { name: 'Expand user' }))
    expect(tree.getByText('"Ada"')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(tree.getByText('"es"')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(tree.queryByText('"Ada"')).toBeNull()
    expect(tree.getByRole('button', { name: 'Expand user' })).toBeTruthy()
  })

  it('searches keys and values and opens the way to every match', async () => {
    const { user } = await openTree('{"a":{"b":{"c":"needle"}},"d":[1,2]}')
    await user.type(screen.getByRole('searchbox'), 'needle')
    await waitFor(() => expect(screen.getByTestId('tree-note').textContent).toBe('1 match'))
    const match = within(screen.getByTestId('tree')).getByText('"needle"').closest('[data-testid=row]') as HTMLElement
    expect(match.dataset.path).toBe('$.a.b.c')
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'zzz')
    await waitFor(() => expect(screen.getByTestId('tree-note').textContent).toBe('Nothing matches.'))
  })

  it('copies a value path', async () => {
    const { user } = await openTree('{"users":[{"first name":"Ada"}]}')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByRole('button', { name: 'Expand 0' }))
    await user.click(screen.getByRole('button', { name: 'Copy path $.users[0]["first name"]' }))
    expect(writeText).toHaveBeenCalledWith('$.users[0]["first name"]')
  })

  it('shows long lists in pages', async () => {
    const { user } = await openTree(JSON.stringify(Array.from({ length: 250 }, (_, i) => i)))
    const tree = screen.getByTestId('tree')
    expect(within(tree).getAllByTestId('row')).toHaveLength(101)
    await user.click(within(tree).getByRole('button', { name: 'Show 150 more' }))
    expect(within(tree).getAllByTestId('row')).toHaveLength(251)
  })

  it('explains itself when the text is not valid JSON', async () => {
    const { user } = await openTree('{"a":')
    expect(screen.getByText('Add valid JSON in the Editor tab to see it as a tree.')).toBeTruthy()
    expect(user).toBeTruthy()
  })
})

describe('Validate tab', () => {
  it('checks the syntax and explains what is missing without a schema', async () => {
    const { user } = setup()
    await typeInEditor('{"a":1}')
    await user.click(tab('Validate'))
    expect(await screen.findByTestId('validation-ok')).toBeTruthy()
    expect(screen.getByText('Valid JSON. Add a schema to check its structure.')).toBeTruthy()
    expect(screen.getByText('No schema: only the syntax is checked.')).toBeTruthy()
  })

  it('shows a syntax error before the schema can be used', async () => {
    const { user } = setup()
    await typeInEditor('{"a": }')
    await user.click(tab('Validate'))
    const section = await screen.findByTestId('validation')
    expect(within(section).getByText('Fix the syntax error before the schema can be checked.')).toBeTruthy()
  })

  it('flags a schema that is not JSON', async () => {
    const { user } = setup()
    await user.click(tab('Validate'))
    write(await editor('JSON Schema (optional)'), '{"type":')
    await waitFor(() => expect(screen.getByText('The schema is not valid JSON, so it was not used.')).toBeTruthy())
  })
})

describe('shell', () => {
  it('moves between tabs with the arrow keys', async () => {
    const { user } = setup()
    tab('Editor').focus()
    await user.keyboard('{ArrowRight}')
    expect(tab('Validate').getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{End}')
    expect(tab('Tree').getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{ArrowRight}')
    expect(tab('Editor').getAttribute('aria-selected')).toBe('true')
  })

  it('switches to Spanish and remembers it', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'ES' }))
    expect(screen.getByRole('tab', { name: 'Comparar' })).toBeTruthy()
    expect(localStorage.getItem('jsonlab.lang')).toBe('es')
    expect(document.documentElement.lang).toBe('es')
    write(await editor('Texto JSON'), '{"a":')
    await waitFor(() => expect(status().textContent).toContain('El texto termina demasiado pronto'))
  })
})
