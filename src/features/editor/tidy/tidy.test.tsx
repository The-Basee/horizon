import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Diagram, events, type Operation } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
}
const PINNED: Diagram = {
  ...DIAGRAM,
  components: DIAGRAM.components?.map((it) => ({ ...it, pin: { x: 0, y: 0 } })),
}

/** `isHeld`: a batch is saved, and the window does not hear of it yet. */
let rust: { diagram: Diagram; geometry: string | null; revision: number; isHeld: boolean }
let batches: Operation[][]

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size, and does not know the captured pointer that a list asks about
  for (const [side, size] of [
    ['Width', 1000],
    ['Height', 600],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, `client${side}`, 'get').mockReturnValue(size)
    vi.spyOn(HTMLElement.prototype, `offset${side}`, 'get').mockReturnValue(size)
  }
  HTMLElement.prototype.hasPointerCapture ??= () => false
  rust = { diagram: DIAGRAM, geometry: null, revision: 1, isHeld: false }
  batches = []
  mockIPC(
    (command, args) => {
      if (command === 'get_drawing') return []
      if (command === 'get_diagram') {
        const { diagram, geometry, revision } = rust
        return structuredClone({ diagram, geometry, revision })
      }
      if (command !== 'apply_batch') return null
      const { operations } = args as { operations: Operation[] }
      batches.push(operations)
      rust.diagram = operations.reduce(applied, rust.diagram)
      rust.geometry = null
      rust.revision += 1
      if (!rust.isHeld) setTimeout(tellWindow)
      return { revision: rust.revision, created: {}, changed_ids: [] }
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const tellWindow = () =>
  events.diagramChanged.emit({
    diagram_id: ID,
    revision: rust.revision,
    actor: 'user',
    changed_ids: [],
  })

function applied(diagram: Diagram, operation: Operation): Diagram {
  if (operation.op === 'set_diagram') return { ...diagram, direction: operation.direction }
  if (operation.op === 'update_group') {
    const { direction } = operation.patch
    return { ...diagram, groups: diagram.groups?.map((group) => ({ ...group, direction })) }
  }
  if (operation.op !== 'unpin') return diagram
  const { target } = operation
  const components = diagram.components?.map((it) => (it.id === target ? { ...it, pin: null } : it))
  return { ...diagram, components }
}

async function open(diagram: Diagram) {
  rust.diagram = diagram
  render(<Views project={PROJECT} isPanelOpen onLeave={() => {}} />)
  await screen.findByRole('group', { name: /Web app/ })
}
const pressKey = () => fireEvent.keyDown(document.body, { key: 'T', shiftKey: true })
async function choose(option: string) {
  const details = within(screen.getByRole('complementary', { name: 'Details' }))
  await userEvent.click(details.getByRole('combobox', { name: 'Direction' }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

it('nothing_to_do: says that it is already tidy', async () => {
  await open(DIAGRAM)

  pressKey()

  expect(await screen.findByText('Already tidy')).toBeVisible()
  expect(batches).toEqual([[{ op: 'relayout' }]])
})

it('says nothing when something moved', async () => {
  const places = lineUp(DIAGRAM, 1)
  const web = { x: 0, y: 300, w: 184, h: 60 }
  rust.geometry = JSON.stringify({ ...places, boxes: { ...places.boxes, web } })
  await open(DIAGRAM)
  const top = () => screen.getByRole('group', { name: 'Web app' }).style.transform
  const before = top()

  pressKey()

  await waitFor(() => expect(top()).not.toBe(before))
  expect(screen.queryByText('Already tidy')).not.toBeInTheDocument()
})

it('waits for the first Tidy up before the second one', async () => {
  await open(DIAGRAM)
  rust.isHeld = true

  pressKey()
  await waitFor(() => expect(batches).toHaveLength(1))
  pressKey()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(batches).toHaveLength(1)

  rust.isHeld = false
  await tellWindow()
  await waitFor(() => expect(batches).toHaveLength(2))
})

it('has nothing to tidy up in an empty diagram', async () => {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  rust.diagram = {}
  await tellWindow()

  await waitFor(() => expect(screen.getByRole('button', { name: 'Tidy up' })).toBeDisabled())
  pressKey()
  expect(batches).toEqual([])
})

it('asks about the pins after a new direction, and can release them', async () => {
  await open(PINNED)

  await choose('Top to bottom')

  expect(await screen.findByText('2 pinned components stayed in place')).toBeVisible()
  expect(batches).toEqual([[{ op: 'set_diagram', direction: 'TB' }]])
  await userEvent.click(screen.getByRole('button', { name: 'Unpin all' }))
  await waitFor(() => expect(batches).toHaveLength(2))
  const unpins = ['web', 'api'].map((target) => ({ op: 'unpin', target }))
  expect(batches[1]).toEqual([...unpins, { op: 'relayout' }])
  expect(screen.queryByText(/stayed in place/)).not.toBeInTheDocument()
})

it('asks only about the pins of the group that turned, and can keep them', async () => {
  await open(PINNED)
  fireEvent.click(await screen.findByRole('group', { name: /Server/ }))
  await screen.findByRole('heading', { name: 'Group' })

  await choose('Top to bottom')

  expect(await screen.findByText('1 pinned component stayed in place')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Keep pins' }))
  expect(screen.queryByText(/stayed in place/)).not.toBeInTheDocument()
  expect(batches).toHaveLength(1)
})

it('asks nothing after a new direction when nothing is pinned', async () => {
  await open(DIAGRAM)

  await choose('Top to bottom')

  await waitFor(() => expect(batches).toHaveLength(1))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByRole('button', { name: 'Keep pins' })).not.toBeInTheDocument()
  expect(screen.queryByText('Already tidy')).not.toBeInTheDocument()
})

it('shows the whole diagram again when a part of it is out of view', async () => {
  await open(DIAGRAM)
  const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
  const opened = view()
  for (let i = 0; i < 8; i++)
    fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true })
  await waitFor(() => expect(view()).not.toBe(opened))
  const places = lineUp(DIAGRAM, 1)
  const web = { x: 0, y: 300, w: 184, h: 60 }
  rust.geometry = JSON.stringify({ ...places, boxes: { ...places.boxes, web } })
  rust.revision += 1
  await tellWindow()

  pressKey()

  await waitFor(() => expect(view()).toBe(opened))
})

it('zooms out when the diagram became wider than the window', async () => {
  const inLine = (count: number): Diagram => ({
    components: ['Web app', 'B', 'C', 'D', 'E', 'F']
      .slice(0, count)
      .map((name) => ({ id: name, name })),
  })
  const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
  // it fills the window, so its left edge is already where a wider one starts
  await open(inLine(4))
  const opened = view()
  const places = lineUp(inLine(6), 2)
  const web = { x: 0, y: 300, w: 184, h: 60 }
  rust.diagram = inLine(6)
  rust.geometry = JSON.stringify({ ...places, boxes: { ...places.boxes, 'Web app': web } })
  rust.revision += 1
  await tellWindow()
  await screen.findByRole('group', { name: 'F' })
  expect(view()).toBe(opened)

  pressKey()

  await waitFor(() => expect(view()).not.toBe(opened))
})

/** Three arrows across and three down, which cross 9 times. The layout of this test draws them without a crossing. */
const CROSSED: Diagram = {
  components: ['Web app', 'B', 'C', 'D'].map((name) => ({ id: name, name })),
  connections: [0, 1, 2, 3, 4, 5].map((index) => ({
    id: `arrow-${index}`,
    from: index < 3 ? 'Web app' : 'C',
    to: index < 3 ? 'B' : 'D',
  })),
}
/** As after many small changes: `count` arrows go down. */
async function cross(count: number) {
  const places = lineUp(CROSSED, rust.revision + 1)
  const routes = Object.fromEntries(
    [0, 1, 2, 3, 4, 5].map((index) => {
      const at = 1000 + (index % 3) * 20
      const isAcross = index < 3
      const end = isAcross || index - 3 < count ? 1100 : 990
      const points = isAcross
        ? [
            { x: 900, y: at },
            { x: end, y: at },
          ]
        : [
            { x: at, y: 900 },
            { x: at, y: end },
          ]
      return [`arrow-${index}`, { points }]
    }),
  )
  rust.geometry = JSON.stringify({ ...places, routes })
  rust.revision += 1
  await tellWindow()
}
const proposal = () => screen.queryByText('Many arrows cross each other now')
const pause = () => new Promise((resolve) => setTimeout(resolve, 1700))

it('proposes Tidy up once, when the arrows cross twice as much as they need to', async () => {
  await open(CROSSED)
  await cross(3)

  expect(
    await screen.findByText('Many arrows cross each other now', {}, { timeout: 3000 }),
  ).toBeVisible()
  expect(batches).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  await cross(3)
  await pause()
  expect(proposal()).not.toBeInTheDocument()
}, 10_000)

it('tidies up from the proposal', async () => {
  await open(CROSSED)
  await cross(3)

  const text = await screen.findByText('Many arrows cross each other now', {}, { timeout: 3000 })
  const notice = within(text.parentElement ?? document.body)
  await userEvent.click(notice.getByRole('button', { name: 'Tidy up' }))

  await waitFor(() => expect(batches).toEqual([[{ op: 'relayout' }]]))
  expect(proposal()).not.toBeInTheDocument()
}, 10_000)

it('proposes nothing for a few crossings, or for a diagram that was only opened', async () => {
  rust.revision = 0
  rust.diagram = CROSSED
  await cross(3)
  await open(CROSSED)
  await pause()
  expect(proposal()).not.toBeInTheDocument()

  await cross(2)
  await pause()
  expect(proposal()).not.toBeInTheDocument()
}, 10_000)
