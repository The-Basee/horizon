import { EditorView } from '@codemirror/view'
import { mockIPC } from '@tauri-apps/api/mocks'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AppError, Diagram } from '@/ipc'
import { isMac } from '@/lib/platform'
import { useDiagramStore } from '@/stores/diagram-store'
import { useProjectStore } from '@/stores/project-store'
import { fakeProject } from '@/test/fake-projects'
import { DocumentPage, HiddenDocument } from '.'

const START = '<!-- horizon:components:start -->'
const END = '<!-- horizon:components:end -->'
const API = { id: 'api', name: 'REST API' }
const STORE = { id: 'store', name: 'PostgreSQL' }

let ID = ''
let count = 0
let rust: { text: string; tables: string[]; refuses: AppError | null; isOn: boolean }
const onShow = vi.fn()
const onWanted = vi.fn()

/** As Rust does it: only between the marks. */
function tableIn(text: string) {
  const names = useDiagramStore.getState().diagram?.components?.map(({ name }) => name)
  const block = `${START}\n| Name | ${names?.join(' ')}\n${END}`
  const [start, end] = [text.indexOf(START), text.indexOf(END)]
  const markdown = start < 0 ? null : text.slice(0, start) + block + text.slice(end + END.length)
  return { block, markdown }
}

beforeEach(() => {
  ID = `links${count++}`
  rust = { text: '', tables: [], refuses: null, isOn: false }
  onShow.mockClear()
  onWanted.mockClear()
  // jsdom has none
  Element.prototype.scrollIntoView = () => {}
  mockIPC(
    (command, args) => {
      const sent = args as { markdown: string; isOn: boolean }
      if (command === 'get_document') return { markdown: rust.text, hash: rust.text }
      if (command === 'save_document') {
        rust.text = sent.markdown
        return { markdown: rust.text, hash: rust.text }
      }
      if (command === 'components_table') {
        rust.tables.push(sent.markdown)
        if (rust.refuses) throw rust.refuses
        return tableIn(sent.markdown)
      }
      if (command === 'set_table_refresh') {
        rust.isOn = sent.isOn
        return fakeProject({ id: ID })
      }
      if (command === 'list_projects') return [fakeProject({ id: ID, refreshes_table: rust.isOn })]
      return null
    },
    { shouldMockEvents: true },
  )
  draw({ components: [API, STORE] })
  useProjectStore.setState({ projects: [fakeProject({ id: ID })] })
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
  act(() => useDiagramStore.setState(useDiagramStore.getInitialState(), true))
})

const draw = (diagram: Diagram) => act(() => useDiagramStore.setState({ diagram }))
const page = (wanted: string | null = null) => (
  <DocumentPage projectId={ID} live={null} onShow={onShow} wanted={wanted} onWanted={onWanted} />
)
const setAutomatic = () =>
  act(() =>
    useProjectStore.setState({ projects: [fakeProject({ id: ID, refreshes_table: true })] }),
  )

async function edit(text: string): Promise<EditorView> {
  rust.text = text
  render(page())
  await userEvent.click(await screen.findByRole('radio', { name: 'Edit' }))
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'arch.md' }))
  if (!view) throw new Error('there is no editor')
  return view
}

function type(view: EditorView, text: string) {
  act(() => {
    for (const letter of text) {
      const { head } = view.state.selection.main
      view.dispatch({
        changes: { from: head, insert: letter },
        selection: { anchor: head + letter.length },
        userEvent: 'input.type',
      })
    }
  })
}
const press = (view: EditorView, key: string) => fireEvent.keyDown(view.contentDOM, { key })
const doc = (view: EditorView) => view.state.doc.toString()

async function choose(item: string, role: 'menuitem' | 'menuitemcheckbox' = 'menuitem') {
  await userEvent.click(screen.getByRole('button', { name: 'Components table' }))
  await userEvent.click(await screen.findByRole(role, { name: item }))
}
const REFRESH = 'Insert or refresh the table'

it('goes to the canvas from a link, with the pointer or the keyboard', async () => {
  rust.text = 'The [REST API](#c-api) answers.'
  render(page())
  const link = await screen.findByRole('link', { name: 'REST API' })

  await userEvent.click(link)
  fireEvent.keyDown(link, { key: 'Enter' })

  expect(onShow.mock.calls).toEqual([['api'], ['api']])
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('goes to the canvas from the text that is edited, with the key', async () => {
  await edit('The [REST API](#c-api) answers.')
  const link = document.querySelector('[data-component=api]') as Element

  fireEvent.mouseDown(link)
  expect(onShow).not.toHaveBeenCalled()
  fireEvent.mouseDown(link, isMac ? { metaKey: true } : { ctrlKey: true })

  expect(onShow).toHaveBeenCalledExactlyOnceWith('api')
})

it('broken_link_marked: when its component is deleted, until Undo brings it back', async () => {
  const missing = 'This component is not in the diagram any more.'
  await edit('The [REST API](#c-api) and [PostgreSQL](#c-store).')
  expect(screen.queryByTitle(missing)).toBeNull()

  draw({ components: [STORE] })
  expect(screen.getByTitle(missing)).toHaveTextContent('[REST API](#c-api)')
  await userEvent.click(screen.getByRole('radio', { name: 'Preview' }))
  // the editor is still there, hidden
  const marked = () => screen.queryAllByTitle(missing).filter((link) => !link.closest('[hidden]'))
  expect(marked().map((link) => link.textContent)).toEqual([`REST API (${missing})`])
  expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['PostgreSQL'])

  draw({ components: [API, STORE] })
  expect(screen.getByRole('link', { name: 'REST API' })).toBeVisible()
  expect(marked()).toEqual([])
})

it('writes a link after @, chosen with the keyboard', async () => {
  const view = await edit('')
  type(view, 'See @')
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
    'PostgreSQL',
    'REST API',
  ])
  press(view, 'ArrowDown')
  expect(screen.getByRole('option', { name: 'REST API' })).toHaveAttribute('aria-selected', 'true')
  press(view, 'ArrowUp')
  type(view, 'api')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  press(view, 'Enter')

  expect(doc(view)).toBe('See [REST API](#c-api)')
  expect(screen.queryByRole('option')).toBeNull()
})

it('writes a link with the pointer, and lets a person type an @', async () => {
  const view = await edit('')
  type(view, 'me@')
  expect(screen.queryByRole('option')).toBeNull()
  type(view, ' @')
  press(view, 'Escape')
  type(view, 'R')
  expect(screen.queryByRole('option')).toBeNull()

  type(view, ' @')
  fireEvent.mouseDown(screen.getByRole('option', { name: 'PostgreSQL' }))
  expect(doc(view)).toBe('me@ @R [PostgreSQL](#c-store)')
})

it('finds the first link of a component, or says that there is none', async () => {
  rust.text = '[one](#c-api) [two](#c-api)'
  const { rerender } = render(page('api'))
  await waitFor(() => expect(screen.getByRole('link', { name: 'one' })).toHaveFocus())
  expect(onWanted).toHaveBeenCalled()

  rerender(page())
  rerender(page('store'))
  expect(await screen.findByText(/arch.md has no link to PostgreSQL yet/)).toBeVisible()

  rerender(page())
  await userEvent.click(screen.getByRole('radio', { name: 'Edit' }))
  rerender(page('api'))
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: 'arch.md' }))
  expect(view?.state.selection.main).toMatchObject({ from: 0, to: 13 })
})

it('writes the new name of a component in its links, also when only the canvas is shown', async () => {
  rust.text = '[REST API](#c-api) and [the API](#c-api)'
  render(<HiddenDocument projectId={ID} />)
  await waitFor(() => expect(useDiagramStore.getState().diagram).not.toBeNull())
  await act(async () => {})

  draw({ components: [{ ...API, name: 'Gateway' }, STORE] })

  await waitFor(() => expect(rust.text).toBe('[Gateway](#c-api) and [the API](#c-api)'))
})

it('inserts the table, then makes only it again', async () => {
  const view = await edit('Above')
  await choose(REFRESH)
  await waitFor(() =>
    expect(doc(view)).toContain(`Above\n\n${START}\n| Name | REST API PostgreSQL`),
  )
  expect(screen.getByText(/what you type in it is replaced/)).toBeVisible()

  draw({ components: [STORE] })
  await choose(REFRESH)
  await waitFor(() => expect(doc(view)).toBe(`Above\n\n${START}\n| Name | PostgreSQL\n${END}`))
  expect(screen.getByText(/The table was made again/)).toBeVisible()

  await choose(REFRESH)
  expect(await screen.findByText('The table is the same as the diagram.')).toBeVisible()
})

it('marks_missing: changes nothing, and says why', async () => {
  const view = await edit(`${START}\n`)
  rust.refuses = { code: 'INVALID_VALUE', message: 'the end mark is missing', problems: [] }
  await choose(REFRESH)

  expect(await screen.findByText('the end mark is missing')).toBeVisible()
  expect(doc(view)).toBe(`${START}\n`)
})

it('remembers that the table follows the diagram', async () => {
  await edit('')
  await choose('Refresh when the diagram changes', 'menuitemcheckbox')
  await waitFor(() => expect(rust.isOn).toBe(true))
  expect(screen.getByText(/what you type in it is replaced/)).toBeVisible()
})

it('auto_refresh_waits until the person has stopped typing for 2 seconds', async () => {
  const view = await edit(`${START}\n${END}\n`)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  setAutomatic()

  await wait(1500)
  act(() => view.dispatch({ selection: { anchor: view.state.doc.length } }))
  type(view, 'More')
  await wait(1500)
  expect(rust.tables).toEqual([])
  await wait(600)
  expect(rust.tables).toHaveLength(1)
  expect(doc(view)).toBe(`${START}\n| Name | REST API PostgreSQL\n${END}\nMore`)
  // the cursor stays where the person writes
  expect(view.state.selection.main.head).toBe(view.state.doc.length)

  // only the diagram starts it again
  type(view, '!')
  await wait(3000)
  expect(rust.tables).toHaveLength(1)
  draw({ components: [API] })
  await wait(2100)
  expect(doc(view)).toBe(`${START}\n| Name | REST API\n${END}\nMore!`)
})

it('does not touch the table by itself when the person did not choose it', async () => {
  await edit(`${START}\n${END}\n`)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  draw({ components: [API] })
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(rust.tables).toEqual([])
})
