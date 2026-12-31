import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Diagram, Operation, Point } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { arrange, tidyUp, togglePins } from './arrange'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
}
/** The components are at 0 and 300, 184 wide and 60 high, and the group is at 0, 200. */
const GEOMETRY = lineUp(DIAGRAM, 1)

let rust: { diagram: Diagram; batches: Operation[][]; error: unknown }

beforeEach(() => {
  fakeLayout()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  // jsdom gives no size
  for (const name of ['clientWidth', 'offsetWidth'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(1000)
  }
  for (const name of ['clientHeight', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(600)
  }
  rust = { diagram: DIAGRAM, batches: [], error: null }
  mockIPC(
    (command, args) => {
      if (command === 'get_diagram') return { diagram: rust.diagram, revision: 1, geometry: null }
      if (command === 'get_drawing') return []
      if (command === 'apply_batch') {
        if (rust.error) throw rust.error
        rust.batches.push((args as { operations: Operation[] }).operations)
        return { revision: 2, created: {}, changed_ids: [] }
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

const pinned = (pins: Record<string, Point>): Diagram => ({
  ...DIAGRAM,
  components: DIAGRAM.components?.map((component) => ({ ...component, pin: pins[component.id] })),
})
async function open(name = 'Web app') {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  return screen.findByRole('group', { name })
}
/** The canvas takes a click only after it has measured what it shows. */
async function openSelected(name = 'Web app') {
  const web = await open(name)
  await waitFor(() => {
    fireEvent.click(web)
    expect(screen.getByRole('group', { name: `${name}, selected` })).toBeInTheDocument()
  })
}
const place = () =>
  screen.getByRole('group', { name: /Web app/ }).style.transform.replaceAll(' ', '')

it('moves what is selected with the arrow keys, and pins only that, once', async () => {
  await openSelected()

  for (let i = 0; i < 3; i++) fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'ArrowUp' })
  expect(place()).toBe('translate(24px,-8px)')
  expect(rust.batches).toEqual([])
  fireEvent.keyUp(document.body, { key: 'ArrowRight' })

  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toEqual([{ op: 'pin', target: 'web', position: { x: 24, y: -8 } }])
})

it('esc_restores: Escape brings everything back, and saves nothing', async () => {
  await openSelected()

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'Escape' })

  expect(place()).toBe('translate(0px)')
  expect(rust.batches).toEqual([])
})

it('brings everything back when it is not saved', async () => {
  rust.error = { code: 'DB_READ_ONLY', message: 'the disk is full' }
  await openSelected()

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyUp(document.body, { key: 'ArrowRight' })

  expect(await screen.findByText(/Not saved: the disk is full/)).toBeVisible()
  await waitFor(() => expect(place()).toBe('translate(0px)'))
})

it('pin_survives_tidy: Tidy up keeps what is pinned', async () => {
  rust.diagram = pinned({ web: { x: 8, y: 8 } })
  await open('Web app, pinned')

  await userEvent.click(screen.getByRole('button', { name: 'Tidy up' }))
  await waitFor(() => expect(rust.batches).toEqual([[{ op: 'relayout' }]]))
})

it('can release what is pinned when it tidies up', async () => {
  rust.diagram = pinned({ web: { x: 8, y: 8 } })
  await open('Web app, pinned')

  await userEvent.click(screen.getByRole('button', { name: 'More ways to tidy up' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Tidy up and unpin all' }))
  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toEqual([{ op: 'unpin', target: 'web' }, { op: 'relayout' }])
})

it('has one way to tidy up when nothing is pinned', async () => {
  await open()

  expect(screen.getByRole('button', { name: 'Tidy up' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'More ways to tidy up' })).not.toBeInTheDocument()
  // small changes can leave a board that a whole layout draws better
  expect(tidyUp(DIAGRAM)).toEqual([{ op: 'relayout' }])
})

it('pins what is selected with Shift+P, then releases it. P alone is the pencil', async () => {
  await openSelected()
  expect(screen.queryByTestId('pin-mark')).not.toBeInTheDocument()

  fireEvent.keyDown(document.body, { key: 'p' })
  expect(rust.batches).toEqual([])
  fireEvent.keyDown(document.body, { key: 'P', shiftKey: true })

  await waitFor(() =>
    expect(rust.batches).toEqual([[{ op: 'pin', target: 'web', position: { x: 0, y: 0 } }]]),
  )
  const diagram = pinned({ web: { x: 0, y: 0 } })
  expect(togglePins({ diagram, geometry: GEOMETRY }, ['web'])).toEqual([
    { op: 'unpin', target: 'web' },
  ])
  // the ones that are not pinned yet come first
  expect(togglePins({ diagram, geometry: GEOMETRY }, ['web', 'server'])).toEqual([
    { op: 'pin', target: 'api', position: { x: 300, y: 0 } },
  ])
})

it('says and shows that a component is pinned', async () => {
  rust.diagram = pinned({ web: { x: 0, y: 0 } })
  await openSelected('Web app, pinned')

  expect(screen.getByRole('group', { name: 'REST API' })).toBeInTheDocument()
  expect(screen.getByTestId('pin-mark')).toHaveAttribute('data-shown', 'true')
})

it('shows two pins on top of each other, and Fix moves one of them', async () => {
  rust.diagram = pinned({ web: { x: 0, y: 0 }, api: { x: 40, y: 16 } })
  await open('Web app, pinned')

  expect(await screen.findByText('2 pinned components are in the way')).toBeVisible()
  expect(screen.getAllByTestId('pin-conflict').length).toBeGreaterThan(0)
  await userEvent.click(screen.getByRole('button', { name: 'Fix' }))
  await waitFor(() => expect(rust.batches).toHaveLength(1))
  expect(rust.batches[0]).toMatchObject([{ op: 'pin' }])

  await userEvent.click(screen.getByRole('button', { name: 'Unpin' }))
  await waitFor(() => expect(rust.batches).toHaveLength(2))
  expect(rust.batches[1]).toEqual([
    { op: 'unpin', target: 'web' },
    { op: 'unpin', target: 'api' },
  ])
})

it('says nothing when the pins agree', async () => {
  rust.diagram = pinned({ web: { x: 0, y: 0 }, api: { x: 400, y: 16 } })
  await open('Web app, pinned')

  expect(screen.queryByText(/in the way/)).not.toBeInTheDocument()
  expect(screen.queryByTestId('pin-conflict')).not.toBeInTheDocument()
})

it('changes the group of what is dropped in or out of it', () => {
  const inside = {
    ...GEOMETRY,
    boxes: { ...GEOMETRY.boxes, web: { x: 10, y: 220, w: 184, h: 60 } },
  }
  const picture = { diagram: DIAGRAM, geometry: inside }

  // one component: the person chose the group, and not the place
  expect(arrange(picture, ['web'], { x: 100, y: 250 })).toEqual([
    { op: 'move_to_group', target: 'web', group: 'server' },
  ])
  // several, or with the keys: they stay as they were put. The layout of this test draws the API out of its group
  expect(arrange(picture, ['web', 'api'])).toEqual([
    { op: 'move_to_group', target: 'web', group: 'server' },
    { op: 'move_to_group', target: 'api', group: null },
    { op: 'pin', target: 'web', position: { x: 10, y: 220 } },
    { op: 'pin', target: 'api', position: { x: 300, y: 0 } },
  ])
  const linked = { ...DIAGRAM, connections: [{ id: 'a', from: 'web', to: 'server' }] }
  expect(arrange({ diagram: linked, geometry: inside }, ['web'])[0]).toMatchObject({ op: 'pin' })
})

it('sends the pin again when the group changes, because Rust removes it', () => {
  const diagram = pinned({ api: { x: 300, y: 0 } })

  expect(arrange({ diagram, geometry: GEOMETRY }, ['api'])).toEqual([
    { op: 'move_to_group', target: 'api', group: null },
    { op: 'pin', target: 'api', position: { x: 300, y: 0 } },
  ])
})

it('pins what a group holds when the group is moved', () => {
  expect(arrange({ diagram: DIAGRAM, geometry: GEOMETRY }, ['server'])).toEqual([
    { op: 'pin', target: 'api', position: { x: 300, y: 0 } },
  ])
})
