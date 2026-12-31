import { describe, expect, it } from 'vitest'
import { benchmarkNames, check, layoutInNode, readBenchmark } from '../../benchmarks/layout.ts'
import type { Diagram, Point } from '../ipc/index.ts'
import { moveItems } from './pins.ts'
import type { Geometry } from './types.ts'

const DIAGRAM: Diagram = {
  groups: [{ id: 'server', name: 'Server' }],
  components: [
    { id: 'web', name: 'Web app' },
    { id: 'api', name: 'REST API', group: 'server' },
    { id: 'db', name: 'Database', group: 'server' },
  ],
  connections: [
    { id: 'https', from: 'web', to: 'api', label: 'HTTPS' },
    { id: 'sql', from: 'api', to: 'db', label: 'SQL' },
  ],
}

/** Everything where it is, and some of it elsewhere. */
function pinned(diagram: Diagram, { boxes }: Geometry, moved: Record<string, Point> = {}): Diagram {
  const components = diagram.components?.map((component) => {
    const { x = 0, y = 0 } = boxes[component.id] ?? {}
    return { ...component, pin: moved[component.id] ?? { x, y } }
  })
  return { ...diagram, components }
}

it('pin_on_drop: a component is where the person put it, without a defect', async () => {
  const before = await layoutInNode(DIAGRAM)
  const diagram = pinned(DIAGRAM, before, { web: { x: 400, y: 400 } })

  const geometry = await layoutInNode(diagram)

  expect(geometry.boxes.web).toMatchObject({ x: 400, y: 400 })
  expect(geometry.boxes.db).toEqual(before.boxes.db)
  expect(check(diagram, geometry).defects).toEqual([])
})

it('pin_survives_agent_batch: something new finds a free place and moves nothing', async () => {
  const before = await layoutInNode(DIAGRAM)
  const arranged = pinned(DIAGRAM, before, { web: { x: -300, y: 200 } })
  const { boxes } = await layoutInNode(arranged)
  const diagram: Diagram = {
    ...arranged,
    components: [...(arranged.components ?? []), { id: 'mobile', name: 'Mobile app' }],
    connections: [...(arranged.connections ?? []), { id: 'rest', from: 'mobile', to: 'api' }],
  }

  const geometry = await layoutInNode(diagram)

  expect(geometry.boxes).toMatchObject(boxes)
  expect(check(diagram, geometry).defects).toEqual([])
})

it('group_grows_for_pin: the frame goes around a member that was moved', async () => {
  const before = await layoutInNode(DIAGRAM)
  const diagram = pinned(DIAGRAM, before, { db: { x: 1200, y: 300 } })

  const geometry = await layoutInNode(diagram)

  expect(check(diagram, geometry).defects).toEqual([])
  const { x = 0, w = 0 } = geometry.groups.server?.frame ?? {}
  expect(x + w).toBeGreaterThan(1200 + (geometry.boxes.db?.w ?? 0))
})

it('moves a group with its members, and draws their arrows again', async () => {
  const geometry = await layoutInNode(DIAGRAM)

  const moved = moveItems({ diagram: DIAGRAM, geometry }, ['server'], { x: 80, y: 240 })

  expect(moved.boxes.web).toEqual(geometry.boxes.web)
  expect(moved.boxes.db?.y).toBe((geometry.boxes.db?.y ?? 0) + 240)
  expect(moved.groups.server?.title.x).toBe((geometry.groups.server?.title.x ?? 0) + 80)
  expect(check(DIAGRAM, moved).defects).toEqual([])
})

it('still draws an arrow between two components on top of each other', async () => {
  const before = await layoutInNode(DIAGRAM)
  const { x = 0, y = 0 } = before.boxes.db ?? {}
  const diagram = pinned(DIAGRAM, before, { api: { x: x + 8, y: y + 8 } })

  const { routes } = await layoutInNode(diagram)

  expect(routes.sql?.points.length).toBeGreaterThan(1)
})

describe('a board that the person arranged', () => {
  it.each(benchmarkNames)('%s has no defect', async (name) => {
    const automatic = readBenchmark(name)
    const diagram = pinned(automatic, await layoutInNode(automatic))

    const geometry = await layoutInNode(diagram)

    expect(check(diagram, geometry).defects).toEqual([])
  })
})
