import { mockIPC } from '@tauri-apps/api/mocks'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Component, type Diagram, events } from '@/ipc'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const CLAUDE = 'agent:claude-code'
const component = (index: number): Component => ({ id: `c${index}`, name: `Service ${index}` })
const many = (count: number) => Array.from({ length: count }, (_, index) => component(index))

let rust: { diagram: Diagram; revision: number; actors: string[]; undone: number }
let isHidden: boolean

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date'],
    shouldAdvanceTime: true,
  })
  fakeLayout()
  isHidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => isHidden)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  rust = { diagram: { components: [component(0)] }, revision: 1, actors: [], undone: 0 }
  mockIPC(
    async (command, args) => {
      if (command === 'get_diagram') {
        return { diagram: rust.diagram, revision: rust.revision, geometry: null }
      }
      if (command === 'recent_changes') {
        const { count } = args as { count: number }
        const last = rust.actors.slice(-count).reverse()
        return last.map((actor) => ({ id: 'batch', text: '', actor, at: 0 }))
      }
      if (command === 'undo') {
        rust.undone += 1
        const actor = rust.actors.pop()
        await changed('user', rust.diagram, [])
        return {
          revision: rust.revision,
          changed_ids: [`c${rust.undone}`],
          change: { id: 'batch', text: '', actor, at: 0 },
        }
      }
      return command === 'get_drawing' || command === 'get_assets' ? [] : null
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function changed(actor: string, diagram: Diagram, changed_ids: string[]) {
  rust.diagram = diagram
  rust.revision += 1
  const { revision } = rust
  await events.diagramChanged.emit({ diagram_id: ID, revision, actor, changed_ids })
}
async function batch(actor: string, diagram: Diagram, ids: string[]) {
  rust.actors.push(actor)
  await act(() => changed(actor, diagram, ids))
}
async function open() {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => undefined} />)
  await screen.findByRole('group', { name: 'Service 0' })
}
const outlines = () => screen.queryAllByTestId('agent-outline')
const message = (text: string) => screen.findByText(text, { selector: 'span' })
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000))
const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
function setHidden(hidden: boolean) {
  isHidden = hidden
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

it('outlines the 8 items of a batch for 5 seconds, and says how many for 8', async () => {
  await open()
  const connections = [{ id: 'link', from: 'c0', to: 'c1' }]
  const ids = [...many(8).slice(1), { id: 'link' }].map(({ id }) => id)
  await batch(CLAUDE, { components: many(8), connections }, ids)

  expect(await message('Claude Code changed 8 items')).toBeVisible()
  expect(screen.getAllByRole('status')[0]).toHaveTextContent('Claude Code changed 8 items')
  await waitFor(() => expect(outlines()).toHaveLength(8))
  // the name is on the last one only
  expect(screen.getAllByText('Claude Code')).toHaveLength(1)

  wait(5)
  expect(outlines()).toEqual([])
  fireEvent.pointerEnter(screen.getByRole('button', { name: 'Undo' }))
  wait(20)
  expect(screen.getByRole('button', { name: 'Undo' })).toBeVisible()
  const text = screen.getByText('Claude Code changed 8 items', { selector: 'span' })
  fireEvent.pointerLeave(text.closest('.pointer-events-auto') as Element)
  wait(8)
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('undo_all_batches: three batches are one message, said once, and one Undo removes them', async () => {
  await open()
  for (const count of [2, 3, 4]) {
    await batch(CLAUDE, { components: many(count) }, [`c${count - 1}`])
    wait(1)
  }

  expect(await message('Claude Code changed 3 items')).toBeVisible()
  expect(screen.getAllByRole('status')[0]).toHaveTextContent('Claude Code changed 1 item')
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

  expect(await screen.findByText('Undone: 3 changes by Claude Code')).toBeVisible()
  expect(rust.undone).toBe(3)
  expect(screen.queryByText(/Claude Code changed/, { selector: 'span' })).toBeNull()
  expect(outlines()).toEqual([])
})

it('hides Undo after a change of the person, and undoes nothing that came meanwhile', async () => {
  await open()
  await batch(CLAUDE, { components: many(2) }, ['c1'])
  await message('Claude Code changed 1 item')
  // a change that the interface did not hear of yet
  rust.actors.push('user')
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull())
  expect(rust.undone).toBe(0)

  await batch(CLAUDE, { components: many(3) }, ['c2'])
  await batch('user', { components: many(4) }, ['c3'])
  expect(await message('Claude Code changed 1 item')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('view_never_moves by itself, and Show goes there', async () => {
  await open()
  // the first view is made when the canvas has a size
  await waitFor(() => expect(view()).not.toContain('translate(0px'))
  const before = view()
  await batch(CLAUDE, { components: many(9) }, ['c8'])
  await waitFor(() => expect(outlines()).toHaveLength(1))
  wait(1)
  expect(view()).toBe(before)

  wait(5)
  fireEvent.click(screen.getByRole('button', { name: 'Show' }))
  // reduced_motion: at once
  await waitFor(() => expect(view()).not.toBe(before))
  expect(outlines()).toHaveLength(1)
})

it('puts one outline around 200 items', async () => {
  await open()
  const components = many(200)
  await batch(
    CLAUDE,
    { components },
    components.map(({ id }) => id),
  )
  expect(await message('Claude Code changed 200 items')).toBeVisible()
  await waitFor(() => expect(outlines()).toHaveLength(1))
})

it('names what was deleted, and has nothing to show then', async () => {
  await open()
  await batch(CLAUDE, { components: [component(1)] }, ['c0'])
  expect(await screen.findByText('Deleted: Service 0')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Show' })).toBeNull()
})

it('waits for the person while the window is hidden', async () => {
  await open()
  setHidden(true)
  await batch(CLAUDE, { components: many(2) }, ['c1'])
  wait(60)
  await batch(CLAUDE, { components: many(3) }, ['c2'])
  wait(60)
  setHidden(false)

  const text = 'Changes while you were away: Claude Code changed 2 items'
  expect(await message(text)).toBeVisible()
  expect(screen.getAllByRole('status')[0]).toHaveTextContent(text)
  expect(outlines()).toHaveLength(2)
  wait(8)
  expect(outlines()).toEqual([])
  expect(screen.queryByText(text, { selector: 'span' })).toBeNull()
})
