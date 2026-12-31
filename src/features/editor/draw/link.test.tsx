import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Diagram, events, type Mark, type Operation } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { canLink, connectionAt, itemAt } from './item-at'
import { useToolStore } from './tool-store'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
}

/** The Rust side: every diagram since the start, and the drawing. */
let rust: { history: Diagram[]; revision: number; marks: Mark[]; error: unknown }
const now = () => rust.history.at(-1) ?? {}

function apply(diagram: Diagram, operation: Operation): Diagram {
  const { connections = [] } = diagram
  if (operation.op === 'connect') {
    const { from, to } = operation
    return { ...diagram, connections: [...connections, { id: 'link', from, to }] }
  }
  if (operation.op === 'disconnect') return { ...diagram, connections: [] }
  if (operation.op !== 'update_connection') return diagram
  const { label } = operation.patch
  return { ...diagram, connections: connections.map((one) => ({ ...one, label })) }
}

async function changed() {
  rust.revision += 1
  const { revision } = rust
  await events.diagramChanged.emit({ diagram_id: ID, revision, actor: 'user', changed_ids: [] })
  return revision
}

beforeEach(() => {
  fakeLayout()
  useToolStore.setState(useToolStore.getInitialState())
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const name of ['clientWidth', 'offsetWidth'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(1000)
  }
  for (const name of ['clientHeight', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(600)
  }
  rust = { history: [DIAGRAM], revision: 1, marks: [], error: null }
  mockIPC(
    async (command, args) => {
      if (command === 'get_diagram') {
        return { diagram: now(), revision: rust.revision, geometry: null }
      }
      if (command === 'get_drawing') return []
      if (command === 'save_drawing') rust.marks = (args as { marks: Mark[] }).marks
      if (command === 'undo') {
        rust.history.pop()
        return { revision: await changed(), changed_ids: [] }
      }
      if (command === 'apply_batch') {
        if (rust.error) throw rust.error
        const { operations } = args as { operations: Operation[] }
        rust.history.push(operations.reduce(apply, now()))
        return { revision: await changed(), created: { link: 'link' }, changed_ids: [] }
      }
      return null
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open() {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  await screen.findByRole('group', { name: 'Web app' })
}
const press = (key: string, options = {}) => fireEvent.keyDown(document.body, { key, ...options })

/** A place of the canvas, on the screen. */
function onScreen(x: number, y: number) {
  const { transform = '' } =
    document.querySelector<HTMLElement>('.react-flow__viewport')?.style ?? {}
  const [left = 0, top = 0, zoom = 1] = (transform.match(/-?[\d.]+/g) ?? []).map(Number)
  return { clientX: left + x * zoom, clientY: top + y * zoom, pointerId: 1, button: 0 }
}
/** With the arrow, without the release. The components are at 0 and at 300, 184 wide and 60 high. */
function drag(from: [number, number], to: [number, number]) {
  press('r')
  fireEvent.pointerDown(screen.getByTestId('sketch'), onScreen(...from))
  fireEvent.pointerMove(window, onScreen(...to))
}
const release = () => fireEvent.pointerUp(window, { pointerId: 1 })
const link = (name = 'Web app to REST API') => screen.findByRole('img', { name })

it('links two components with the arrow, and then writes on the link', async () => {
  await open()

  drag([90, 30], [390, 30])
  expect(screen.getAllByTestId('link-end')).toHaveLength(2)
  release()
  await userEvent.type(await screen.findByRole('textbox', { name: 'Label' }), 'HTTPS{Enter}')

  expect(await link('Web app to REST API: HTTPS, selected')).toBeInTheDocument()
  expect(now().connections).toEqual([{ id: 'link', from: 'web', to: 'api', label: 'HTTPS' }])
  expect(rust.marks).toEqual([])
})

it('undoes the label, the link and then the drawing before it', async () => {
  await open()
  drag([0, 300], [200, 400])
  release()
  await waitFor(() => expect(rust.marks).toHaveLength(1))
  drag([90, 30], [390, 30])
  release()
  await userEvent.type(await screen.findByRole('textbox', { name: 'Label' }), 'HTTPS{Enter}')
  await link('Web app to REST API: HTTPS, selected')

  press('z', { ctrlKey: true })
  await link('Web app to REST API, selected')
  press('z', { ctrlKey: true })
  await waitFor(() => expect(screen.queryByRole('img', { name: /Web app to/ })).toBeNull())
  expect(rust.marks).toHaveLength(1)

  press('z', { ctrlKey: true })
  await waitFor(() => expect(rust.marks).toEqual([]))
  expect(now()).toBe(DIAGRAM)
})

it('links with the keyboard, and deletes the link', async () => {
  await open()

  press('r')
  fireEvent.keyDown(screen.getByRole('group', { name: 'Web app' }), { key: 'Enter' })
  expect(screen.getAllByTestId('link-end')).toHaveLength(1)
  fireEvent.keyDown(screen.getByRole('group', { name: 'REST API' }), { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('textbox', { name: 'Label' }), { key: 'Escape' })
  await link('Web app to REST API, selected')

  press('Delete')
  await waitFor(() => expect(now().connections).toEqual([]))
})

it('keeps an arrow that does not link two items as a drawing', async () => {
  await open()

  drag([90, 30], [90, 400])
  // only the one that it starts from
  expect(screen.getAllByTestId('link-end')).toHaveLength(1)
  release()

  await waitFor(() => expect(rust.marks).toHaveLength(1))
  expect(rust.marks[0]?.shape).toMatchObject({ from: { id: 'web' }, to: null })
  expect(now().connections).toBeUndefined()
})

it('says why a link was refused', async () => {
  rust.error = { code: 'DB_READ_ONLY', message: 'the disk is full' }
  await open()

  drag([90, 30], [390, 30])
  release()

  expect(await screen.findByText(/Not saved: the disk is full/)).toBeVisible()
})

it('changes the name of a component with the text tool', async () => {
  await open()

  press('t')
  fireEvent.click(screen.getByTestId('sketch'), onScreen(90, 30))

  expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('Web app')
})

it('finds what is under a point', () => {
  const connections = [{ id: 'link', from: 'web', to: 'api' }]
  const geometry = lineUp({ ...DIAGRAM, connections }, 1)

  expect(itemAt(geometry, { x: 10, y: 10 })).toBe('web')
  expect(itemAt(geometry, { x: 10, y: 250 })).toBe('server')
  expect(itemAt(geometry, { x: 250, y: 30 })).toBeNull()
  expect(connectionAt(geometry, { x: 250, y: 36 }, 8)).toBe('link')
  expect(connectionAt(geometry, { x: 250, y: 60 }, 8)).toBeNull()
})

it('does not link an item with itself or with its own group', () => {
  expect(canLink(DIAGRAM, 'web', 'server')).toBe(true)
  expect(canLink(DIAGRAM, 'api', 'server')).toBe(false)
  expect(canLink(DIAGRAM, 'server', 'api')).toBe(false)
  expect(canLink(DIAGRAM, 'web', 'web')).toBe(false)
  expect(canLink(DIAGRAM, 'web', null)).toBe(false)
})
