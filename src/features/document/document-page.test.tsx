import { EditorView } from '@codemirror/view'
import { mockIPC } from '@tauri-apps/api/mocks'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QuitQuestion } from '@/components/quit-question'
import { type AppError, type Document, events } from '@/ipc'
import { isMac } from '@/lib/platform'
import { followQuit, useQuitStore } from '@/stores/quit-store'
import { DocumentPage } from '.'

/** A new one for each test: a text that was not saved waits for its project. */
let ID = ''
let count = 0
const shown: string[] = []
const hash = (markdown: string) => `hash of ${markdown}`
const make = (markdown: string): Document => ({ markdown, hash: hash(markdown) })

/** The Rust side: one document, saved only over the text it was made from. */
let rust: {
  document: Document | null
  saves: string[]
  typing: boolean[]
  hasQuit: boolean
  refuses: AppError | null
}

const error = (code: AppError['code'], message: string): AppError => ({
  code,
  message,
  problems: [],
})

beforeEach(() => {
  ID = `p${count++}`
  useQuitStore.setState({ isAsking: false })
  rust = { document: make('# Shop'), saves: [], typing: [], hasQuit: false, refuses: null }
  mockIPC(
    (command, args) => {
      if (command === 'get_document' && rust.refuses?.code === 'DAMAGED') throw rust.refuses
      if (command === 'get_document') return rust.document
      if (command === 'create_document') {
        rust.document = make('# Shop\n\n## Overview\n')
        return rust.document
      }
      if (command === 'quit') rust.hasQuit = true
      if (command === 'document_typing') rust.typing.push((args as { isTyping: boolean }).isTyping)
      if (command !== 'save_document') return null
      if (rust.refuses) throw rust.refuses
      const { markdown, baseHash } = args as { markdown: string; baseHash: string | null }
      if ((rust.document?.hash ?? null) !== baseHash) throw error('DOCUMENT_CHANGED', 'changed')
      rust.saves.push(markdown)
      rust.document = make(markdown)
      return rust.document
    },
    { shouldMockEvents: true },
  )
})

afterEach(async () => {
  vi.useRealTimers()
  cleanup()
  // saves what a test left, as when the app stops
  rust.refuses = null
  const stop = followQuit()
  await events.quitting.emit()
  await waitFor(() => expect(rust.hasQuit).toBe(true))
  stop()
})

const open = () =>
  render(
    <DocumentPage
      projectId={ID}
      live={null}
      onShow={(id) => shown.push(id)}
      wanted={null}
      onWanted={() => {}}
    />,
  )

async function edit() {
  await userEvent.click(await screen.findByRole('radio', { name: 'Edit' }))
  return editor()
}

function editor(): EditorView {
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'arch.md' }))
  if (!view) throw new Error('there is no editor')
  return view
}

/** jsdom has no typing in an editable element: the editor gets the letters as from a keyboard. */
function type(text: string, at = editor().state.doc.length) {
  act(() =>
    editor().dispatch({
      changes: { from: at, insert: text },
      selection: { anchor: at + text.length },
      userEvent: 'input.type',
    }),
  )
}

/** An agent, or the linked folder, saves another text. */
async function changesOutside(markdown: string) {
  rust.document = make(markdown)
  await act(() =>
    events.documentChanged.emit({ project_id: ID, hash: hash(markdown), actor: 'agent:Claude' }),
  )
}

it('opens as GitHub shows it', async () => {
  open()

  expect(await screen.findByRole('heading', { name: 'Shop' })).toBeVisible()
  expect(screen.queryByRole('toolbar')).toBeNull()
})

it('creates the outline, ready to be edited', async () => {
  rust.document = null
  open()

  await userEvent.click(await screen.findByRole('button', { name: 'Create arch.md' }))

  await waitFor(() => expect(editor().state.doc.toString()).toBe('# Shop\n\n## Overview\n'))
  expect(rust.saves).toEqual([])
})

it('saves once, half a second after the last key', async () => {
  open()
  await edit()
  vi.useFakeTimers()

  type(' A')
  await act(() => vi.advanceTimersByTimeAsync(400))
  type('B')
  await act(() => vi.advanceTimersByTimeAsync(499))
  expect(rust.saves).toEqual([])
  await act(() => vi.advanceTimersByTimeAsync(1))

  expect(rust.saves).toEqual(['# Shop AB'])
})

it('tells Rust while something is not saved, so that agents wait', async () => {
  open()
  await edit()
  expect(rust.typing).toEqual([])

  type(' A')
  type('B')
  expect(rust.typing).toEqual([true])
  await waitFor(() => expect(rust.saves).toEqual(['# Shop AB']))

  await waitFor(() => expect(rust.typing).toEqual([true, false]))
  await changesOutside('# Shop, by an agent')
  await waitFor(() => expect(editor().state.doc.toString()).toBe('# Shop, by an agent'))
  expect(rust.typing).toEqual([true, false])
})

it('saves at once when the text is left', async () => {
  open()
  await edit()
  type('!')

  await userEvent.click(screen.getByRole('radio', { name: 'Preview' }))

  await waitFor(() => expect(rust.saves).toEqual(['# Shop!']))
  expect(await screen.findByRole('heading', { name: 'Shop!' })).toBeVisible()
})

it('saves_before_close: the last letters are saved, then the app stops', async () => {
  const stop = followQuit()
  open()
  await edit()
  type(' last')

  await act(() => events.quitting.emit())

  await waitFor(() => expect(rust.hasQuit).toBe(true))
  expect(rust.saves).toEqual(['# Shop last'])
  stop()
})

it('saves the typed text when another one arrives while the app stops', async () => {
  const stop = followQuit()
  open()
  await edit()
  type(', mine')
  // the event about it did not arrive yet
  rust.document = make('# Shop, theirs')

  await act(() => events.quitting.emit())

  await waitFor(() => expect(rust.hasQuit).toBe(true))
  expect(rust.saves).toEqual(['# Shop, mine'])
  stop()
})

it.each([
  ['a curved quote', '”', true],
  ['a long dash', '—', true],
  ['a corrected word', 'shops', false],
])('refuses what the system writes by itself: %s', async (_, data, isRefused) => {
  open()
  await edit()
  const event = new InputEvent('beforeinput', {
    inputType: 'insertReplacementText',
    data,
    bubbles: true,
    cancelable: true,
  })

  screen.getByRole('textbox', { name: 'arch.md' }).dispatchEvent(event)

  expect(event.defaultPrevented).toBe(isRefused)
})

it('saves when the document is closed, and reads it after that save', async () => {
  const { unmount } = open()
  await edit()
  type(' last')

  unmount()
  open()

  expect(await screen.findByRole('heading', { name: 'Shop last' })).toBeVisible()
  expect(rust.saves).toEqual(['# Shop last'])
})

it('outside_change_no_draft: takes the text and keeps the cursor', async () => {
  open()
  const view = await edit()
  act(() => view.dispatch({ selection: { anchor: 4 } }))

  await changesOutside('A line\n\n# Shop')

  await waitFor(() => expect(view.state.doc.toString()).toBe('A line\n\n# Shop'))
  expect(view.state.sliceDoc(0, view.state.selection.main.head)).toBe('A line\n\n# Sh')
  expect(screen.queryByText(/changed outside/)).toBeNull()
  expect(rust.saves).toEqual([])

  await userEvent.keyboard(isMac ? '{Meta>}z{/Meta}' : '{Control>}z{/Control}')
  expect(view.state.doc.toString()).toBe('A line\n\n# Shop')

  // nothing is left of the text around the cursor: it stays as far from the start
  await changesOutside('Something else, and longer')
  await waitFor(() => expect(view.state.doc.toString()).toBe('Something else, and longer'))
  expect(view.state.selection.main.head).toBe('A line\n\n# Sh'.length)

  // also when the lines end in another way
  await changesOutside('Something else,\r\nand longer')
  await waitFor(() => expect(view.state.doc.lines).toBe(2))
  expect(view.state.selection.main.head).toBe('A line\n\n# Sh'.length)
})

it.each([
  ['Keep mine', '# Shop, mine', ['# Shop, mine']],
  ['Use the other', '# Shop, theirs', []],
])('outside_change_with_draft: %s', async (button, text, saves) => {
  open()
  const view = await edit()
  type(', mine')
  await changesOutside('# Shop, theirs')

  expect(await screen.findByText('This document changed outside the editor.')).toBeVisible()
  expect(view.state.doc.toString()).toBe('# Shop, mine')
  expect(rust.saves).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: button }))

  await waitFor(() => expect(rust.document?.markdown).toBe(text))
  await waitFor(() => expect(view.state.doc.toString()).toBe(text))
  expect(rust.saves).toEqual(saves)
  expect(screen.queryByText(/changed outside/)).toBeNull()
})

it('shows both texts where they are not the same', async () => {
  open()
  await edit()
  type(', mine')
  await changesOutside('# Shop, theirs')

  await userEvent.click(await screen.findByRole('button', { name: 'Compare' }))

  expect(screen.getByRole('region', { name: 'Mine' })).toHaveTextContent('# Shop, mine')
  expect(screen.getByRole('region', { name: 'The other' })).toHaveTextContent('# Shop, theirs')
})

it('asks again when the document is left without an answer, and keeps mine on quit', async () => {
  const stop = followQuit()
  const { unmount } = open()
  await edit()
  type(', mine')
  await changesOutside('# Shop, theirs')
  await screen.findByRole('button', { name: 'Keep mine' })
  unmount()
  const again = open()

  expect(await screen.findByRole('button', { name: 'Keep mine' })).toBeVisible()
  expect(rust.saves).toEqual([])
  again.unmount()
  await act(() => events.quitting.emit())

  await waitFor(() => expect(rust.hasQuit).toBe(true))
  expect(rust.saves).toEqual(['# Shop, mine'])
  stop()
})

it('forgets the other text when it goes back to what it was', async () => {
  open()
  await edit()
  type(', mine')
  await changesOutside('# Shop, theirs')
  await screen.findByRole('button', { name: 'Keep mine' })

  await changesOutside('# Shop')

  await waitFor(() => expect(rust.saves).toEqual(['# Shop, mine']))
  expect(screen.queryByRole('button', { name: 'Keep mine' })).toBeNull()
})

it('asks before it quits when the text cannot be saved', async () => {
  const stop = followQuit()
  render(<QuitQuestion />)
  open()
  await edit()
  type(' big')
  rust.refuses = error('DISK_FULL', 'the disk is full')

  await act(() => events.quitting.emit())

  expect(await screen.findByRole('dialog', { name: 'Quit without saving?' })).toBeVisible()
  expect(rust.hasQuit).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Quit without saving' }))
  expect(rust.hasQuit).toBe(true)
  stop()
})

it('says why a text is not saved, and has it when the document is opened again', async () => {
  const { unmount } = open()
  await edit()
  type(' big')
  rust.refuses = error('DISK_FULL', 'the disk is full')
  await userEvent.click(screen.getByRole('radio', { name: 'Preview' }))
  expect(await screen.findByText('Not saved: the disk is full')).toBeVisible()

  unmount()
  await act(async () => {})
  rust.refuses = null
  open()

  expect(await screen.findByRole('heading', { name: 'Shop big' })).toBeVisible()
  await waitFor(() => expect(rust.saves).toEqual(['# Shop big']))
})

it.each([
  ['Windows', 'a\r\nb\r\n', 'a\r\nb\r\n!'],
  ['two', 'a\r\nb\n', 'a\r\nb\n!'],
])('keeps the line ends of a file with %s line ends', async (_, before, after) => {
  rust.document = make(before)
  open()
  await edit()

  type('!')
  await userEvent.click(screen.getByRole('radio', { name: 'Preview' }))

  await waitFor(() => expect(rust.saves).toEqual([after]))
})

it('writes with the toolbar, and undoes it apart from the rest', async () => {
  open()
  const view = await edit()
  act(() => view.dispatch({ selection: { anchor: 2, head: 6 } }))

  await userEvent.click(screen.getByRole('button', { name: /^Bold/ }))
  expect(view.state.doc.toString()).toBe('# **Shop**')
  await userEvent.click(screen.getByRole('button', { name: 'Insert diagram' }))
  expect(view.state.doc.toString()).toBe('# **Shop**\n\n![Architecture](horizon/diagram.svg)')
  await userEvent.click(screen.getByRole('textbox', { name: 'arch.md' }))
  await userEvent.keyboard(isMac ? '{Meta>}z{/Meta}' : '{Control>}z{/Control}')

  expect(view.state.doc.toString()).toBe('# **Shop**')
})

it('corrects the spelling of the text and not of the code, each line in its direction', async () => {
  rust.document = make('text `code`\n\n```\nblock\n```')
  open()
  await edit()

  const content = screen.getByRole('textbox', { name: 'arch.md' })
  expect(content).toHaveAttribute('spellcheck', 'true')
  const off = [...content.querySelectorAll('[spellcheck=false]')].map((one) => one.textContent)
  expect(off).toEqual(['`code`', '```', 'block', '```'])
  expect(content.querySelector('.cm-line')).toHaveAttribute('dir', 'auto')
})

it('says why the document cannot be read, and tries again', async () => {
  rust.refuses = error('DAMAGED', 'the data is damaged')
  open()

  expect(await screen.findByRole('alert')).toHaveTextContent('the data is damaged')
  rust.refuses = null
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByRole('heading', { name: 'Shop' })).toBeVisible()
})
