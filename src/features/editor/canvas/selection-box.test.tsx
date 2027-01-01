import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Diagram, Point } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { itemsIn } from './items-in'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const DIAGRAM: Diagram = {
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
    { id: 'db', name: 'Orders' },
  ],
  groups: [{ id: 'server', name: 'Server' }],
  connections: [{ id: 'https', from: 'web', to: 'api' }],
}
/** The components are at 0, 300 and 600, 184 wide and 60 high, and the group is at 0, 200, 212 wide and 110 high. */
const PICTURE = { diagram: DIAGRAM, geometry: lineUp(DIAGRAM, 1) }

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
  mockIPC(
    (command) => {
      if (command === 'get_diagram') return { diagram: DIAGRAM, revision: 1, geometry: null }
      return command === 'get_drawing' ? [] : null
    },
    { shouldMockEvents: true },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const pane = () => document.querySelector('.react-flow__pane') as HTMLElement
const view = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
const selected = () =>
  screen.queryAllByRole('group', { name: /, selected$/ }).map((item) => item.dataset.id)

/** Drags on the canvas, between two points of the diagram. */
function drag(from: Point, to: Point) {
  const [x = 0, y = 0, zoom = 1] = (view()?.match(/-?[\d.]+/g) ?? []).map(Number)
  const at = (point: Point) => ({
    clientX: x + point.x * zoom,
    clientY: y + point.y * zoom,
    pointerId: 1,
    isPrimary: true,
    button: 0,
  })
  fireEvent.pointerDown(pane(), at(from))
  fireEvent.pointerMove(pane(), at(to))
  fireEvent.pointerUp(pane(), at(to))
  fireEvent.click(pane(), at(to))
}
async function open() {
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  await screen.findByRole('group', { name: 'Web app' })
}

it('takes each component it touches', () => {
  expect(itemsIn(PICTURE, { x: 100, y: -20, w: 250, h: 40 })).toEqual(['web', 'api'])
  expect(itemsIn(PICTURE, { x: 190, y: -20, w: 100, h: 200 })).toEqual([])
})

it('takes a group only when it holds all of it, and then not what is in it', () => {
  expect(itemsIn(PICTURE, { x: -10, y: 150, w: 100, h: 200 })).toEqual([])
  expect(itemsIn(PICTURE, { x: -10, y: -10, w: 520, h: 330 })).toEqual(['server', 'web'])
})

it('selects with a box, without the arrows, and does not move the board', async () => {
  await open()
  await waitFor(() => {
    drag({ x: -20, y: -20 }, { x: 320, y: 20 })
    expect(selected()).toEqual(['web', 'api'])
  })

  drag({ x: 590, y: -20 }, { x: 620, y: 20 })

  expect(selected()).toEqual(['db'])
  expect(document.querySelector('.react-flow__edge.selected')).toBeNull()
  // or a drag would move the board
  expect(pane()).not.toHaveClass('draggable')
})

it('adds to the selection with Shift, and a click leaves only one', async () => {
  await open()
  await waitFor(() => {
    drag({ x: -20, y: -20 }, { x: 20, y: 20 })
    expect(selected()).toEqual(['web'])
  })

  fireEvent.keyDown(window, { key: 'Shift', code: 'ShiftLeft', shiftKey: true })
  drag({ x: 590, y: -20 }, { x: 620, y: 20 })
  fireEvent.keyUp(window, { key: 'Shift', code: 'ShiftLeft' })
  expect(selected()).toEqual(['web', 'db'])

  fireEvent.click(screen.getByRole('group', { name: 'Orders, selected' }))
  expect(selected()).toEqual(['db'])
})

it('holds the board while Space is down', async () => {
  await open()

  // the canvas listens a moment after it is shown
  await waitFor(() => {
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByTestId('hand')).toBeInTheDocument()
  })

  fireEvent.keyUp(window, { key: ' ', code: 'Space' })
  expect(screen.queryByTestId('hand')).toBeNull()
})

it('selects no text while the box is drawn', async () => {
  await open()
  // the canvas draws a box only after it has measured what it shows
  await waitFor(() => {
    drag({ x: -20, y: -20 }, { x: 20, y: 20 })
    expect(selected()).toEqual(['web'])
  })
  const isTextSelected = () =>
    fireEvent(pane(), new Event('selectstart', { bubbles: true, cancelable: true }))

  fireEvent.pointerDown(pane(), { pointerId: 1, isPrimary: true, button: 0 })
  expect(isTextSelected()).toBe(false)

  fireEvent.pointerUp(pane(), { pointerId: 1, isPrimary: true, button: 0 })
  expect(isTextSelected()).toBe(true)
})
