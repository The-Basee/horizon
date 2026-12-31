import { describe, expect, it } from 'vitest'
import { benchmarkNames, check, layoutInNode, readBenchmark } from '../../benchmarks/layout.ts'
import tokens from '../../docs/design/tokens.json' with { type: 'json' }
import type { Diagram, Point } from '../ipc/index.ts'
import { fixPins, pinConflict } from './pin-conflicts.ts'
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

it('follows the pointer with simple lines when it has to be quick', async () => {
  const geometry = await layoutInNode(DIAGRAM)

  const moved = moveItems({ diagram: DIAGRAM, geometry }, ['web'], { x: 0, y: 240 }, true)

  const { boxes, routes } = moved
  const [web, api] = [boxes.web, boxes.api]
  if (!web || !api) throw new Error('not placed')
  expect(routes.https?.points[0]).toEqual({ x: web.x + web.w, y: Math.round(web.y + web.h / 2) })
  expect(routes.https?.points.at(-1)?.x).toBe(api.x)
  expect(routes.sql).toEqual(geometry.routes.sql)
})

/** Only these are pinned. */
const withPins = (pins: Record<string, Point>): Diagram => ({
  ...DIAGRAM,
  components: DIAGRAM.components?.map((component) => ({ ...component, pin: pins[component.id] })),
})

it('pushes the neighbours that are not pinned away from what is dropped on them', async () => {
  const geometry = await layoutInNode(DIAGRAM)
  const { x = 0, y = 0 } = geometry.boxes.db ?? {}
  const dropped = { x: x + 16, y: y + 8 }
  const diagram = withPins({ web: dropped })

  const next = await layoutInNode(diagram, 2, { diagram: DIAGRAM, geometry })

  expect(next.boxes.web).toMatchObject(dropped)
  expect(check(diagram, next).defects).toEqual([])
  expect(pinConflict(diagram, next, tokens)).toBeNull()
})

it('pin_survives_tidy: a whole new layout goes around what is pinned', async () => {
  const diagram = withPins({ api: { x: 640, y: -200 } })

  const geometry = await layoutInNode(diagram)

  expect(geometry.boxes.api).toMatchObject({ x: 640, y: -200 })
  expect(check(diagram, geometry).defects).toEqual([])
})

describe('pins that contradict each other', () => {
  /** What the person sees after the layout tried, and after Fix. */
  const fixed = async (diagram: Diagram) => {
    const geometry = await layoutInNode(diagram)
    const moves = fixPins(diagram, geometry, tokens)
    const components = diagram.components?.map((component) => {
      const move = moves.find(({ id }) => id === component.id)
      return move ? { ...component, pin: move.position } : component
    })
    const next = { ...diagram, components }
    const after = await layoutInNode(next, 2, { diagram, geometry })
    return { conflict: pinConflict(diagram, geometry, tokens), moves, next, after }
  }

  it('keeps two pins on top of each other, and Fix moves one of them', async () => {
    const pins = { web: { x: 0, y: 0 }, api: { x: 40, y: 16 } }
    const geometry = await layoutInNode(withPins(pins))
    expect(geometry.boxes).toMatchObject(pins)

    const { conflict, moves, next, after } = await fixed(withPins(pins))

    expect(conflict?.pinned).toEqual(['web', 'api'])
    expect(moves).toHaveLength(1)
    // on the grid of what is dropped by hand
    expect([moves[0]?.position.x, moves[0]?.position.y].map((at = 1) => Math.abs(at % 8))).toEqual([
      0, 0,
    ])
    expect(check(next, after).defects).toEqual([])
  })

  it('fix_uses_fewest_moves: the one in the middle, and not its two neighbours', async () => {
    const loose: Diagram = {
      components: [
        { id: 'a', name: 'A', pin: { x: 0, y: 0 } },
        { id: 'b', name: 'B', pin: { x: 160, y: 0 } },
        { id: 'c', name: 'C', pin: { x: 320, y: 0 } },
      ],
    }

    const { conflict, moves, next, after } = await fixed(loose)

    expect(conflict?.pinned).toEqual(['a', 'b', 'c'])
    expect(moves.map(({ id }) => id)).toEqual(['b'])
    expect(check(next, after).defects).toEqual([])
  })

  it('finds a pin inside the frame that two others give to their group', async () => {
    const diagram = withPins({
      api: { x: 0, y: 0 },
      db: { x: 800, y: 0 },
      web: { x: 400, y: 0 },
    })

    const { conflict, moves, next, after } = await fixed(diagram)

    expect(conflict?.items).toContain('server')
    expect(moves).toHaveLength(1)
    expect(check(next, after).defects).toEqual([])
  })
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
