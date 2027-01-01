import { mockIPC } from '@tauri-apps/api/mocks'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type Drawn, events } from '@/ipc'
import { fakeLayout, lineUp } from '@/test/fake-layout'
import { followDrawings } from './draw-for-agents'

const DIAGRAM = {
  title: 'Shop',
  components: [
    { id: 'a', name: 'REST API' },
    { id: 'b', name: 'Store' },
  ],
}

let layout: ReturnType<typeof fakeLayout>
let stop = () => {}

beforeEach(() => {
  layout = fakeLayout()
})
afterEach(() => stop())

/** A Rust side whose agents wait for the diagrams in `waiting`. */
function fakeRust(view: Record<string, unknown> = {}) {
  const rust = {
    waiting: [] as { id: number; diagram_id: string }[],
    answers: [] as { id: number; drawn: Drawn | null }[],
    saved: [] as unknown[],
    replaced: 0,
  }
  mockIPC(
    (command, args) => {
      if (command === 'drawing_requests') return [...rust.waiting]
      if (command === 'get_diagram') {
        if ((args as { diagramId: string }).diagramId === 'gone') throw new Error('not found')
        if (rust.replaced) return { diagram: DIAGRAM, revision: 4 }
        return { diagram: DIAGRAM, revision: 3, ...view }
      }
      if (command === 'get_drawing') return []
      if (command === 'replace_groups') {
        rust.replaced += 1
        rust.saved.push(args)
        return true
      }
      if (command === 'save_layout') rust.saved.push(args)
      if (command === 'answer_drawing') {
        const answer = args as { id: number; drawn: Drawn | null }
        rust.answers.push(answer)
        rust.waiting = rust.waiting.filter(({ id }) => id !== answer.id)
      }
      return null
    },
    { shouldMockEvents: true },
  )
  return rust
}

it('draws a diagram that is not open, and saves its places', async () => {
  const rust = fakeRust()
  rust.waiting = [{ id: 1, diagram_id: 'd' }]

  // the request was there before the page
  stop = followDrawings()

  await vi.waitFor(() => expect(rust.answers).toHaveLength(1))
  const [{ id, drawn } = { id: 0, drawn: null }] = rust.answers
  expect(id).toBe(1)
  expect(drawn?.revision).toBe(3)
  expect(drawn?.svg).toContain('<desc>REST API, Store</desc>')
  expect(drawn?.defects).toEqual([])
  expect(rust.saved).toEqual([
    { diagramId: 'd', revision: 3, geometry: JSON.stringify(lineUp(DIAGRAM, 3)) },
  ])
})

it('uses the places that are saved, and says what is wrong with them', async () => {
  const geometry = lineUp(DIAGRAM, 3)
  geometry.boxes.b = { ...geometry.boxes.a } as never
  const rust = fakeRust({ geometry: JSON.stringify(geometry) })
  stop = followDrawings()

  rust.waiting = [{ id: 2, diagram_id: 'd' }]
  await events.drawingRequested.emit()

  await vi.waitFor(() => expect(rust.answers).toHaveLength(1))
  expect(rust.answers[0]?.drawn?.defects).toEqual([
    { code: 'COMPONENT_OVERLAP', items: ['a', 'b'] },
  ])
  expect(layout.asked).toEqual([])
})

it('answers every agent, also when a diagram cannot be read or placed', async () => {
  const rust = fakeRust()
  layout.isBroken = true
  rust.waiting = [
    { id: 1, diagram_id: 'gone' },
    { id: 2, diagram_id: 'd' },
  ]

  stop = followDrawings()

  await vi.waitFor(() =>
    expect(rust.answers).toEqual([
      { id: 1, drawn: null },
      { id: 2, drawn: null },
    ]),
  )
})

const OLD = { ...DIAGRAM, groups: [{ id: 'g', name: 'Server' }] }

it('turns the groups of an older diagram into rectangles before it draws it', async () => {
  const rust = fakeRust({ diagram: OLD })
  rust.waiting = [{ id: 1, diagram_id: 'd' }]

  stop = followDrawings()

  await vi.waitFor(() => expect(rust.answers[0]?.drawn?.revision).toBe(4))
  expect(rust.replaced).toBe(1)
  // with its places: a large diagram does not wait for a second layout
  expect(rust.saved.find((one) => Object.hasOwn(one as object, 'marks'))).toMatchObject({
    geometry: JSON.stringify({ ...lineUp(DIAGRAM, 4), text: lineUp(OLD, 3).text }),
  })
})
