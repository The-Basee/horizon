import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import tokens from '../docs/design/tokens.json' with { type: 'json' }
import type { Diagram, Direction, Group, Point } from '../src/ipc/index.ts'
import { measureDiagram } from '../src/layout/measure.ts'
import { overlaps } from '../src/layout/shapes.ts'
import { parentsOf } from '../src/layout/tree.ts'
import type { Geometry, Rect } from '../src/layout/types.ts'
import { readMixed, TURNED } from './directions.ts'
import { benchmarkNames, check, layoutInNode, measure, readBenchmark } from './layout.ts'

const directions: Direction[] = ['LR', 'TB']
const component = (id: string, group?: string) => ({ id, name: id, group })

async function layoutAndCheck(diagram: Diagram) {
  const geometry = await layoutInNode(diagram)
  expect(check(diagram, geometry).defects).toEqual([])
  return geometry
}

describe.each(directions)('the benchmarks from %s', (direction) => {
  it.each(benchmarkNames)('%s has no defect', async (name) => {
    const diagram = { ...readBenchmark(name), direction }

    const geometry = await layoutInNode(diagram, 3)

    expect(check(diagram, geometry).defects).toEqual([])
    expect(geometry.revision).toBe(3)
    expect(looseArrows(diagram, geometry)).toEqual([])
    expect(closestEnds(diagram, geometry)).toBeGreaterThanOrEqual(8)
  })
})

describe.each(directions)('group_direction: five diagrams from %s with groups that turn', (direction) => {
  it.each(Object.keys(TURNED))('%s has no defect, and each group has its own direction', async (name) => {
    const diagram = readMixed(name, direction)

    const geometry = await layoutInNode(diagram)

    expect(check(diagram, geometry).defects).toEqual([])
    expect(looseArrows(diagram, geometry)).toEqual([])
    expect(closestEnds(diagram, geometry)).toBeGreaterThanOrEqual(8)
    // the layout is free to draw the arrow of a loop backwards, but not most of them
    const forward = (diagram.connections ?? []).flatMap(({ from, to }) => {
      const [a, b] = [from, to].map((id) => diagram.components?.find((item) => item.id === id))
      const group = diagram.groups?.find(({ id }) => id === a?.group)
      const [start, end] = [geometry.boxes[from], geometry.boxes[to]]
      if (!group?.direction || a?.group !== b?.group || from === to || !start || !end) return []
      return [group.direction === 'TB' ? end.y >= start.y + start.h : end.x >= start.x + start.w]
    })
    if (name !== 'l2-multi-region') expect(forward.length).toBeGreaterThan(0)
    expect(forward.filter(Boolean).length).toBeGreaterThanOrEqual(forward.length * 0.7)
  })
})

/** Arrows with a segment that leans, or an end that is not on the border of its item. */
function looseArrows(diagram: Diagram, { boxes, groups, routes }: Geometry): string[] {
  const isOnBorder = ({ x, y }: Point, { x: left, y: top, w, h }: Rect) =>
    ((x === left || x === left + w) && y >= top && y <= top + h) ||
    ((y === top || y === top + h) && x >= left && x <= left + w)
  return (diagram.connections ?? [])
    .filter(({ id, from, to }) => {
      const points = routes[id]?.points ?? []
      const ends = [
        [points[0], boxes[from] ?? groups[from]?.frame],
        [points.at(-1), boxes[to] ?? groups[to]?.frame],
      ] as const
      const isStraight = points.every((point, index) => {
        const before = points[index - 1] ?? point
        return before.x === point.x || before.y === point.y
      })
      return !isStraight || !ends.every(([point, rect]) => point && rect && isOnBorder(point, rect))
    })
    .map(({ id }) => id)
}

/** Rule 5: the space between two arrows on the same side of an item, where it is the smallest. */
function closestEnds(diagram: Diagram, { boxes, groups, routes }: Geometry): number {
  const ends = new Map<string, number[]>()
  for (const { id, from, to } of diagram.connections ?? []) {
    const points = routes[id]?.points ?? []
    for (const [item, point] of [[from, points[0]], [to, points.at(-1)]] as const) {
      const rect = boxes[item] ?? groups[item]?.frame
      if (!point || !rect) throw new Error(`no end for ${id}`)
      const isOnSide = point.x === rect.x || point.x === rect.x + rect.w
      const side = `${item} ${isOnSide ? `x${point.x}` : `y${point.y}`}`
      ends.set(side, [...(ends.get(side) ?? []), isOnSide ? point.y : point.x])
    }
  }
  const gaps = [...ends.values()].flatMap((places) =>
    places.sort((a, b) => a - b).slice(1).map((place, index) => place - (places[index] ?? 0)),
  )
  return Math.min(...gaps, Number.POSITIVE_INFINITY)
}

/** Nested and empty groups, items without a connection, loops, long texts: what the benchmarks do not mix. */
function randomDiagram(seed: number): Diagram {
  let state = seed
  const random = (below: number) => {
    state = (Math.imul(state, 48271) >>> 0) % 2147483647
    return state % below
  }
  const pick = <T>(list: T[]): T | undefined => list[random(Math.max(1, list.length))]
  const names = ['API', 'Orders service', 'قاعدة البيانات', 'A name that does not fit in the card at all', 'Supercalifragilisticexpialidocious']
  const name = () => pick(names) ?? ''
  const list = <T>(length: number, make: (index: number) => T) => Array.from({ length }, (_, index) => make(index))

  const groups: Group[] = []
  for (let index = random(6); index > 0; index--)
    groups.push({ id: `g${random(1e6)}-${index}`, name: name(), group: random(2) ? pick(groups)?.id : null })
  const components = list(random(30), (index) => ({
    id: `c${random(1e6)}-${index}`,
    name: name(),
    subtitle: random(2) ? name() : null,
    group: random(3) ? pick(groups)?.id : null,
  }))
  const parents = parentsOf({ groups, components })
  const items = [...groups, ...components]
  const connections = list(random(components.length + 10), (index) => ({
    id: `e${random(1e6)}-${index}`,
    from: pick(items)?.id ?? '',
    to: pick(items)?.id ?? '',
    label: random(2) ? name() : null,
  })).filter(({ from, to }) => {
    // the core refuses these
    const isGroupAndItself = from === to && groups.some(({ id }) => id === from)
    return from && !isGroupAndItself && !parents.get(from)?.includes(to) && !parents.get(to)?.includes(from)
  })
  return { direction: random(2) ? 'TB' : 'LR', groups, components, connections }
}

describe('the layout', () => {
  it('gives the same geometry twice, whatever the order of the items', async () => {
    const diagram = readBenchmark('l5-dense')
    const reversed: Diagram = {
      ...diagram,
      groups: diagram.groups?.toReversed(),
      components: diagram.components?.toReversed(),
      connections: diagram.connections?.toReversed(),
    }

    const first = await layoutInNode(diagram)

    expect(await layoutInNode(diagram)).toEqual(first)
    expect(await layoutInNode(reversed)).toEqual(first)
  })

  it('places 40 components and 60 connections in 1 s', async () => {
    const diagram = readBenchmark('l5-dense')
    await layoutInNode(diagram)

    const start = performance.now()
    await layoutInNode(diagram)

    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('has no defect in 100 random diagrams', async () => {
    for (let seed = 1; seed <= 100; seed++) {
      const diagram = randomDiagram(seed)
      const geometry = await layoutInNode(diagram)

      expect(check(diagram, geometry).defects, `diagram ${seed}`).toEqual([])
      expect(closestEnds(diagram, geometry), `diagram ${seed}`).toBeGreaterThanOrEqual(8)
    }
  }, 20_000)

  it('has no defect in 100 random diagrams with mixed directions', async () => {
    for (let seed = 1; seed <= 100; seed++) {
      const random = randomDiagram(seed)
      const groups = random.groups?.map((group, index) => ({
        ...group,
        direction: ([null, 'LR', 'TB'] as const)[(seed + index) % 3],
      }))
      const diagram = { ...random, groups }

      expect(check(diagram, await layoutInNode(diagram)).defects, `diagram ${seed}`).toEqual([])
    }
  }, 20_000)

  it('has no defect after a component is added to, or removed from, 25 random diagrams', async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const whole = randomDiagram(seed)
      const id = whole.components?.at(-1)?.id
      const without = {
        ...whole,
        components: whole.components?.filter((component) => component.id !== id),
        connections: whole.connections?.filter(({ from, to }) => from !== id && to !== id),
      }
      for (const [diagram, next] of [
        [without, whole],
        [whole, without],
      ] as const) {
        const geometry = await layoutInNode(next, 2, { diagram, geometry: await layoutInNode(diagram) })

        expect(check(next, geometry).defects, `diagram ${seed}`).toEqual([])
      }
    }
  }, 20_000)

  it('gives an empty geometry for an empty diagram', async () => {
    const bounds = { x: 0, y: 0, w: 0, h: 0 }

    expect(await layoutInNode({})).toEqual({
      revision: 1,
      bounds,
      boxes: {},
      groups: {},
      routes: {},
      text: {},
    })
  })

  it('draws a group with no member at its smallest size, with its title', async () => {
    const empty = { id: 'g', name: 'Empty' }
    const alone = await layoutAndCheck({ groups: [empty] })
    const connected = await layoutAndCheck({
      groups: [empty],
      components: [component('a')],
      connections: [{ id: 'ag', from: 'a', to: 'g' }],
    })

    const { title } = alone.groups.g ?? {}
    const { frame } = connected.groups.g ?? {}
    expect(title?.w).toBeGreaterThan(20)
    expect(alone.groups.g?.frame).toEqual({ x: 0, y: 0, w: (title?.w ?? 0) + 32, h: 50 })
    expect([frame?.w, frame?.h]).toEqual([alone.groups.g?.frame.w, 50])
  })

  it.each(directions)('puts items without a connection in rows after the others, %s', async (direction) => {
    const alone = ['c', 'd', 'e', 'f'].map((id) => component(id))
    const { boxes } = await layoutAndCheck({
      direction,
      components: [component('a'), component('b'), ...alone],
      connections: [{ id: 'ab', from: 'a', to: 'b' }],
    })

    // after, or beside the last one
    const start = (id: string) => (direction === 'LR' ? boxes[id]?.x : boxes[id]?.y) ?? Number.NaN
    for (const { id } of alone) expect(start(id)).toBeGreaterThanOrEqual(start('b'))
    expect(new Set(alone.map(({ id }) => boxes[id]?.y)).size).toBe(2)
    expect(new Set(alone.map(({ id }) => boxes[id]?.x)).size).toBe(2)
  })

  it('packs groups that no arrow touches, with everything inside', async () => {
    const geometry = await layoutAndCheck({
      groups: [
        { id: 'g', name: 'Outer' },
        { id: 'h', name: 'Inner', group: 'g' },
      ],
      components: [component('a', 'h'), component('b', 'h'), component('c', 'g'), component('d')],
    })

    expect(Object.keys(geometry.boxes)).toHaveLength(4)
  })

  it('moves the members of a group beside its title when an arrow would cross it', async () => {
    // a narrow group under its source: the arrow goes down through the middle of the title
    const diagram: Diagram = {
      direction: 'TB',
      groups: [{ id: 'g', name: 'A title as wide as the card' }],
      components: [component('a'), component('b', 'g')],
      connections: [{ id: 'ab', from: 'a', to: 'b' }],
    }

    const { groups, boxes } = await layoutAndCheck(diagram)

    const { title } = groups.g ?? {}
    expect(boxes.b?.x).toBeGreaterThan((title?.x ?? 0) + (title?.w ?? 0))
  })

  it('makes a loop outside the box of a component connected to itself', async () => {
    const { boxes, routes } = await layoutAndCheck({
      components: [component('a')],
      connections: [{ id: 'aa', from: 'a', to: 'a', label: 'Again' }],
    })

    expect(routes.aa?.label && boxes.a && overlaps(routes.aa.label.rect, boxes.a)).toBe(false)
  })
})

describe('the sizes, with the fonts of the app', () => {
  // widths of the font files, written down: a change of font or of style shows here
  it.each([
    ['PostgreSQL database', 'name', 134.6],
    ['Orders', 'label', 35.9],
    ['قاعدة البيانات', 'name', 73.5],
  ] as const)('measures %s as a %s', (text, part, width) => {
    expect(measure(text, part)).toBeCloseTo(width, 0)
  })

  it('measures an Arabic line whole, because its letters are joined', () => {
    const text = 'قاعدة'
    const apart = [...text].reduce((sum, letter) => sum + measure(letter, 'name'), 0)

    expect(measure(text, 'name')).toBeLessThan(apart - 2)
  })

  it('makes a card higher for a name on two lines', () => {
    const one = { id: 'a', name: 'Orders', subtitle: 'Go' }
    const two = { id: 'b', name: 'Orders and payments service', subtitle: 'Go' }

    const { boxes, text } = measureDiagram({ components: [one, two] }, measure, tokens)

    expect(text.b?.name).toEqual(['Orders and', 'payments service'])
    expect(boxes.get('a')).toEqual({ w: 184, h: 60 })
    expect(boxes.get('b')).toEqual({ w: 184, h: 80 })
  })

  it('keeps the whole text of a label of 60 characters', () => {
    const label = 'Payment confirmed, payment failed, refund created and closed'
    const { labels } = measureDiagram(
      { connections: [{ id: 'ab', from: 'a', to: 'b', label }] },
      measure,
      tokens,
    )

    expect(labels.get('ab')?.lines.join(' ')).toBe(label)
    expect(labels.get('ab')?.lines).toHaveLength(2)
  })
})

// the templates of Home: what a person starts from. Here, because a second file would start the engine twice
const kit = join(process.cwd(), 'kit')
const readKit = (path: string) => JSON.parse(readFileSync(join(kit, path), 'utf8'))
const icons = new Set(
  readdirSync(join(kit, 'packs'))
    // the styles of the groups are not pictures
    .filter((pack) => pack !== 'groups')
    .flatMap((pack) =>
      readKit(`packs/${pack}/pack.json`).entries.map(({ key }: { key: string }) => key),
    ),
)
const templates = readdirSync(join(kit, 'templates'))
  .filter((file) => file.endsWith('.json'))
  .map((file): [string, Diagram] => [file.replace('.json', ''), readKit(`templates/${file}`)])

it.each(templates)('%s has a good size, a title and only icons of the kit', (_, diagram) => {
  const { title, components = [] } = diagram

  expect(title).toBeTruthy()
  expect(components.length).toBeGreaterThanOrEqual(6)
  expect(components.length).toBeLessThanOrEqual(14)
  expect(components.filter(({ icon }) => !icon || !icons.has(icon))).toEqual([])
})

it.each(
  templates.flatMap(([name, diagram]) =>
    (['LR', 'TB'] satisfies Direction[]).map((direction) => ({ name, direction, diagram })),
  ),
)('$name from $direction has no defect and no cut text', async ({ direction, diagram }) => {
  const turned = { ...diagram, direction }

  const geometry = await layoutInNode(turned)

  expect(check(turned, geometry).defects).toEqual([])
  expect(Object.values(geometry.text).filter(({ cut }) => cut)).toEqual([])
})
