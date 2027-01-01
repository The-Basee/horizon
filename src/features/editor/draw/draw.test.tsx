import { mockIPC } from '@tauri-apps/api/mocks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Mark } from '@/ipc'
import { markTextWidth } from '@/lib/mark-text-width'
import { fakeLayout } from '@/test/fake-layout'
import { fakeProject } from '@/test/fake-projects'
import { Views } from '../views/views'
import { useToolStore } from './tool-store'

const ID = '01931b9e-7c1a-7000-8000-000000000001'
const PROJECT = fakeProject({ id: ID, diagram_id: ID })
const NOTE: Mark = {
  id: 'note',
  color: 'slate',
  shape: { type: 'text', at: { x: 300, y: 300 }, text: 'test' },
}

/** The Rust side: the drawing it holds, and what it refuses with. */
let rust: { marks: Mark[]; error: unknown }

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
  rust = { marks: [], error: null }
  mockIPC(
    (command, args) => {
      if (command === 'get_diagram') return { diagram: {}, revision: 0, geometry: null }
      if (command === 'recent_changes') return []
      if (command === 'get_drawing') return structuredClone(rust.marks)
      if (command === 'save_drawing') {
        if (rust.error) throw rust.error
        rust.marks = structuredClone((args as { marks: Mark[] }).marks)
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

async function open(...marks: Mark[]) {
  rust.marks = marks
  render(<Views project={PROJECT} isPanelOpen={false} onLeave={() => {}} />)
  await screen.findByRole('group', { name: 'Drawing' })
}

const press = (key: string, options = {}) => fireEvent.keyDown(document.body, { key, ...options })

/** Presses on something, moves through the points and releases. */
function drag(target: Element, ...points: [number, number][]) {
  const at = ([clientX, clientY] = [0, 0]) => ({ clientX, clientY, pointerId: 1, button: 0 })
  fireEvent.pointerDown(target, at(points[0]))
  for (const point of points.slice(1)) fireEvent.pointerMove(window, at(point))
  fireEvent.pointerUp(window, at(points.at(-1)))
}
/** Where a point of the canvas is in the window. */
function onScreen(x: number, y: number): [number, number] {
  const { transform = '' } =
    document.querySelector<HTMLElement>('.react-flow__viewport')?.style ?? {}
  const [left = 0, top = 0, zoom = 1] = (transform.match(/-?[\d.]+/g) ?? []).map(Number)
  return [left + x * zoom, top + y * zoom]
}
const sketch = () => screen.getByTestId('sketch')
const saved = () => waitFor(() => expect(rust.marks).toHaveLength(1)).then(() => rust.marks[0])

it('draws a line with the pencil, which stays in the hand', async () => {
  await open()
  press('p')
  drag(sketch(), [100, 100], [120, 110], [121, 110], [160, 130])

  // a step under 3 pixels is not kept
  expect((await saved())?.shape).toMatchObject({ type: 'pencil', points: { length: 3 } })
  expect(screen.getByRole('button', { name: 'Draw (P)' })).toHaveAttribute('aria-pressed', 'true')
})

it.each(['Straight', 'Elbow', 'Curved'])('draws an arrow: %s', async (name) => {
  await open()
  press('r')
  await userEvent.click(screen.getByRole('button', { name: `${name} arrow` }))
  await userEvent.click(screen.getByRole('button', { name: 'Red' }))
  drag(sketch(), [100, 100], [300, 200])

  const mark = await saved()
  expect(mark).toMatchObject({ color: 'red', shape: { type: 'arrow', line: name.toLowerCase() } })
  if (mark?.shape.type !== 'arrow') throw new Error('not an arrow')
  const { start, end } = mark.shape
  expect({ x: end.x - start.x, y: end.y - start.y }).toEqual({ x: 200, y: 100 })
  // selected, so that its points can be dragged
  expect(document.querySelectorAll('[data-handle]')).toHaveLength(3)
})

it.each([
  ['s', 'rectangle', 'Rectangle'],
  ['d', 'diamond', 'Diamond'],
  ['o', 'ellipse', 'Circle'],
])('draws a shape with %s, and changes it by a corner', async (key, form, name) => {
  await open()
  press(key)
  drag(sketch(), [100, 100], [300, 200])

  const mark = await saved()
  expect(mark?.shape).toMatchObject({ type: 'figure', form })
  if (mark?.shape.type !== 'figure') throw new Error('not a figure')
  const { start, end } = mark.shape
  expect({ x: end.x - start.x, y: end.y - start.y }).toEqual({ x: 200, y: 100 })
  expect(screen.getByRole('button', { name })).toBeVisible()

  const corner = document.querySelector('[data-handle=right]')
  if (!corner) throw new Error('no handle')
  drag(corner, [300, 100], [340, 60])
  await waitFor(() =>
    expect(rust.marks[0]?.shape).toMatchObject({
      start: { x: start.x, y: start.y - 40 },
      end: { x: end.x + 40, y: end.y },
    }),
  )
})

const SQUARE: Mark = {
  id: 'square',
  color: 'slate',
  shape: { type: 'figure', form: 'rectangle', start: { x: 0, y: 0 }, end: { x: 100, y: 100 } },
}
const HOLDING: Mark = {
  id: 'arrow',
  color: 'slate',
  shape: {
    type: 'arrow',
    line: 'straight',
    start: { x: 100, y: 50 },
    bend: { x: 200, y: 50 },
    end: { x: 300, y: 50 },
    from: { id: 'square', at: { x: 1000, y: 500 } },
  },
}

it('turns a shape with its handle or the keyboard, and its arrow follows', async () => {
  await open(SQUARE, HOLDING)
  fireEvent.focus(screen.getByRole('button', { name: 'Rectangle' }))
  const line = () => screen.getByRole('button', { name: 'Arrow' }).innerHTML
  const before = line()

  // from over the shape to its right: a quarter of a turn
  const turn = document.querySelector('[data-handle=turn]')
  if (!turn) throw new Error('no handle')
  drag(turn, onScreen(50, -28), onScreen(128, 50))
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ angle: 90 }))
  expect(line()).not.toBe(before)

  press('ArrowRight', { shiftKey: true })
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ angle: 105 }))
})

it('starts an arrow on the border of the shape under the pointer', async () => {
  await open(SQUARE)
  const [x, y] = onScreen(90, 50)
  press('r')
  fireEvent.pointerMove(sketch(), { clientX: x, clientY: y, buttons: 0 })
  expect(screen.getAllByTestId('link-end')).toHaveLength(1)

  drag(sketch(), [x, y], [x + 200, y])

  await waitFor(() => expect(rust.marks).toHaveLength(2))
  expect(rust.marks[1]?.shape).toMatchObject({
    start: { x: 100, y: 50 },
    from: { id: 'square', at: { x: 1000, y: 500 } },
    to: null,
  })
})

it('frees an arrow that is moved by hand', async () => {
  await open(SQUARE, HOLDING)
  drag(screen.getByRole('button', { name: 'Arrow' }), [0, 0], [30, 30])

  await waitFor(() =>
    expect(rust.marks[1]?.shape).toMatchObject({ start: { x: 130, y: 80 }, from: null }),
  )
})

it('draws nothing for a click with a shape', async () => {
  await open()
  press('s')
  drag(sketch(), [100, 100], [101, 101])

  expect(rust.marks).toEqual([])
})

it('draws a line without a head', async () => {
  await open()
  press('l')
  drag(sketch(), [100, 100], [300, 200])

  expect((await saved())?.shape).toMatchObject({ type: 'arrow', head: false })
  expect(screen.getByRole('button', { name: 'Line' })).toBeVisible()
})

it('holds the board with the hand, and draws nothing', async () => {
  await open()
  press('h')

  expect(screen.getByTestId('hand')).toBeInTheDocument()
  expect(screen.queryByTestId('sketch')).toBeNull()
  press('v')
  expect(screen.queryByTestId('hand')).toBeNull()
})

it('bends a straight arrow by its middle, and undoes it', async () => {
  await open()
  press('r')
  drag(sketch(), [100, 100], [300, 100])
  await saved()
  const bend = document.querySelector('[data-handle=bend]')
  if (!bend) throw new Error('no handle')
  drag(bend, [200, 100], [200, 40])

  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ line: 'curved' }))
  press('z', { ctrlKey: true })
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ line: 'straight' }))
  press('z', { ctrlKey: true, shiftKey: true })
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ line: 'curved' }))
})

it('writes a text where the person clicks', async () => {
  await open()
  press('t')
  fireEvent.click(sketch(), { clientX: 200, clientY: 200 })
  const field = await screen.findByRole('textbox', { name: 'Text on the canvas' })
  expect(field).toHaveFocus()
  // the letters are not the keys of the tools
  await userEvent.type(field, 'a trap{Enter}line 2{Escape}')

  expect((await saved())?.shape).toMatchObject({ type: 'text', text: 'a trap\nline 2' })
  expect(screen.getByRole('button', { name: /^Text: a trap/ })).toBeInTheDocument()
})

it('keeps nothing of an empty text or of a click with the arrow', async () => {
  await open()
  press('t')
  fireEvent.click(sketch(), { clientX: 200, clientY: 200 })
  await userEvent.type(
    await screen.findByRole('textbox', { name: 'Text on the canvas' }),
    ' {Escape}',
  )
  press('r')
  drag(sketch(), [100, 100], [102, 100])

  expect(rust.marks).toEqual([])
  expect(screen.queryByRole('textbox', { name: 'Text on the canvas' })).toBeNull()
})

it('moves, changes and deletes what is selected', async () => {
  await open(NOTE)
  const note = await screen.findByRole('button', { name: 'Text: test' })
  drag(note, [310, 310], [350, 290])
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ at: { x: 340, y: 280 } }))

  press('ArrowLeft')
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ at: { x: 332, y: 280 } }))

  await userEvent.dblClick(screen.getByRole('button', { name: 'Text: test' }))
  // the old text is selected, so that typing replaces it
  await screen.findByRole('textbox', { name: 'Text on the canvas' })
  await userEvent.keyboard('other{Escape}')
  await waitFor(() => expect(rust.marks[0]?.shape).toMatchObject({ text: 'other' }))

  press('Delete')
  await waitFor(() => expect(rust.marks).toEqual([]))
})

it('says that a drawing was not saved, and keeps it on the screen', async () => {
  await open(NOTE)
  rust.error = { code: 'DISK_FULL', message: 'the disk is full', problems: [] }
  drag(await screen.findByRole('button', { name: 'Text: test' }), [310, 310], [350, 290])

  expect(await screen.findByText('Not saved: the disk is full')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Text: test' })).toBeInTheDocument()
})

it('invites to start until something is drawn', async () => {
  await open()
  expect(screen.getByRole('heading', { name: 'Start with a component' })).toBeInTheDocument()
  press('p')
  drag(sketch(), [100, 100], [160, 130])
  await saved()
  press('Escape')
  expect(screen.queryByRole('heading', { name: 'Start with a component' })).toBeNull()
})

it('opens with the whole drawing in the space beside the details', async () => {
  // the canvas has the whole width until the details are there
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1300)
  await open(NOTE)

  // in the middle of the 1000 pixels that are left
  const x = () => {
    const style = document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform
    return Number.parseFloat(style?.split('(')[1] ?? '')
  }
  const width = Math.ceil(markTextWidth('test'))
  await waitFor(() => expect(x() + 300 + width / 2).toBeCloseTo(500, 0))
})
