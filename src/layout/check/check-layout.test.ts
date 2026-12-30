import { describe, expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import type { Geometry } from '../types'
import { checkLayout } from './check-layout'

type Fixture = {
  expected: { code: string; items: string[] }[]
  diagram: Diagram
  geometry: Geometry
}

const fixtures = import.meta.glob<Fixture>('./__fixtures__/*.json', {
  eager: true,
  import: 'default',
})

function fixture(name: string): Fixture {
  const found = fixtures[`./__fixtures__/${name}.json`]
  if (!found) throw new Error(`no fixture "${name}"`)
  return structuredClone(found)
}

function found({ diagram, geometry }: Pick<Fixture, 'diagram' | 'geometry'>) {
  return checkLayout(diagram, geometry).defects.map(({ code, items }) => ({ code, items }))
}

/** A layout with one straight arrow from A to B, 200 pixels apart, and C far below. */
function simple(): Pick<Fixture, 'diagram' | 'geometry'> {
  const text = { name: ['X'], subtitle: [], cut: false }
  return {
    diagram: {
      components: ['a', 'b', 'c'].map((id) => ({ id, name: 'X' })),
      connections: [{ id: 'ab', from: 'a', to: 'b' }],
    },
    geometry: {
      revision: 1,
      bounds: { x: 0, y: 0, w: 400, h: 400 },
      boxes: {
        a: { x: 0, y: 0, w: 100, h: 60 },
        b: { x: 300, y: 0, w: 100, h: 60 },
        c: { x: 0, y: 340, w: 100, h: 60 },
      },
      groups: {},
      routes: {
        ab: {
          points: [
            { x: 100, y: 30 },
            { x: 300, y: 30 },
          ],
        },
      },
      text: { a: text, b: text, c: text },
    },
  }
}

describe('checkLayout', () => {
  it.each(Object.keys(fixtures))('reports exactly the defect of %s', (path) => {
    const { expected, ...layout } = fixtures[path] as Fixture

    expect(found(layout)).toEqual(expected)
  })

  it('does not take touching for overlapping', () => {
    const layout = simple()
    layout.geometry.boxes.c = { x: 0, y: 60.3, w: 100, h: 60 }

    expect(found(layout)).toEqual([])
    layout.geometry.boxes.c.y = 58
    expect(found(layout)).toEqual([{ code: 'COMPONENT_OVERLAP', items: ['a', 'c'] }])
  })

  it('finds an arrow along the border of a component too close, and at 8 pixels fine', () => {
    const layout = simple()
    layout.geometry.boxes.c = { x: 150, y: 30, w: 100, h: 60 }

    expect(found(layout)).toEqual([{ code: 'ROUTE_TOO_CLOSE', items: ['ab', 'c'] }])
    layout.geometry.boxes.c.y = 38
    expect(found(layout)).toEqual([])
  })

  it('accepts a label on its own arrow', () => {
    expect(found(fixture('correct'))).toEqual([])
  })

  it('accepts two arrows merged at the point where they arrive', () => {
    const layout = simple()
    layout.diagram.connections?.push({ id: 'cb', from: 'c', to: 'b' })
    layout.geometry.routes.cb = {
      points: [
        { x: 100, y: 370 },
        { x: 200, y: 370 },
        { x: 200, y: 30 },
        { x: 300, y: 30 },
      ],
    }

    expect(found(layout)).toEqual([])
    layout.geometry.routes.cb.points[2] = { x: 200, y: 31 }
    layout.geometry.routes.cb.points[3] = { x: 300, y: 31 }
    expect(found(layout)).toEqual([{ code: 'ROUTES_ON_TOP', items: ['ab', 'cb'] }])
  })

  it('finds an arrow hidden under another one between the same two components', () => {
    const layout = simple()
    layout.diagram.connections?.push({ id: 'again', from: 'a', to: 'b' })
    layout.geometry.routes.again = structuredClone(layout.geometry.routes.ab) ?? { points: [] }

    expect(found(layout)).toEqual([{ code: 'ROUTES_ON_TOP', items: ['ab', 'again'] }])
  })

  it('finds a label on another label, and on the title of a group', () => {
    const { diagram, geometry } = fixture('correct')
    const rect = { x: 290, y: 70, w: 60, h: 20 }
    diagram.connections = diagram.connections?.map((item) => ({ ...item, label: 'Reads' }))
    geometry.routes.dc = {
      points: geometry.routes.dc?.points ?? [],
      label: { rect, lines: ['Reads'] },
    }

    expect(found({ diagram, geometry })).toEqual([{ code: 'LABEL_OVERLAP', items: ['ab', 'dc'] }])
    Object.assign(rect, { x: 30, y: 12 })
    expect(found({ diagram, geometry })).toEqual([{ code: 'LABEL_OVERLAP', items: ['dc', 'g'] }])
  })

  it('lets a component connected to itself touch its own box only', () => {
    const layout = simple()
    layout.diagram.connections = [{ id: 'aa', from: 'a', to: 'a' }]
    layout.geometry.routes = {
      aa: {
        points: [
          { x: 100, y: 20 },
          { x: 120, y: 20 },
          { x: 120, y: 40 },
          { x: 100, y: 40 },
        ],
      },
    }

    expect(found(layout)).toEqual([])
    layout.geometry.boxes.c = { x: 110, y: 0, w: 100, h: 60 }
    expect(found(layout)).toEqual([{ code: 'ROUTE_THROUGH_COMPONENT', items: ['aa', 'c'] }])
  })

  it('lets an arrow cross the frame of a group, not its title', () => {
    const layout = simple()
    layout.diagram.groups = [{ id: 'g', name: 'G' }]
    layout.geometry.text.g = { name: ['G'], subtitle: [], cut: false }
    layout.geometry.groups.g = {
      frame: { x: 150, y: 0, w: 100, h: 100 },
      title: { x: 160, y: 60, w: 50, h: 16 },
    }

    expect(found(layout)).toEqual([])
    layout.geometry.groups.g.title.y = 20
    expect(found(layout)).toEqual([{ code: 'ROUTE_THROUGH_COMPONENT', items: ['ab', 'g'] }])
  })

  it('finds two groups that overlap, and not one inside the other', () => {
    const layout = simple()
    const text = { name: ['G'], subtitle: [], cut: false }
    layout.diagram.groups = [
      { id: 'g', name: 'G' },
      { id: 'h', name: 'H', group: 'g' },
    ]
    layout.geometry.groups = {
      g: { frame: { x: 0, y: 100, w: 200, h: 200 }, title: { x: 10, y: 110, w: 20, h: 16 } },
      h: { frame: { x: 20, y: 140, w: 100, h: 100 }, title: { x: 30, y: 150, w: 20, h: 16 } },
    }
    Object.assign(layout.geometry.text, { g: text, h: text })

    expect(found(layout)).toEqual([])
    layout.diagram.groups = layout.diagram.groups.map((group) => ({ ...group, group: null }))
    expect(found(layout)).toEqual([{ code: 'FOREIGN_IN_GROUP', items: ['g', 'h'] }])
  })

  it('finds a text wider than its box when it can measure', () => {
    const { diagram, geometry } = fixture('correct')
    const measure = (text: string) => text.length * 12.1

    const { defects } = checkLayout(diagram, geometry, { measure })

    // "Reads" is 60.5 in 60, within the tolerance; "Group" is 60.5 in 40
    expect(defects.map(({ code, items }) => [code, ...items])).toEqual([['LABEL_CUT', 'g']])
  })

  it('finds a label outside the picture', () => {
    const { diagram, geometry } = fixture('correct')
    geometry.bounds = { x: 0, y: 65, w: 600, h: 175 }

    expect(found({ diagram, geometry })).toEqual([{ code: 'LABEL_CUT', items: ['ab'] }])
  })

  it('has no defect in an empty diagram', () => {
    const bounds = { x: 0, y: 0, w: 0, h: 0 }
    const geometry = { revision: 0, bounds, boxes: {}, groups: {}, routes: {}, text: {} }

    expect(checkLayout({}, geometry)).toEqual({
      defects: [],
      metrics: { crossings: 0, bends: 0, labelsOnArrows: 0, area: 0 },
    })
  })

  it('counts crossings, bends and labels that hide another arrow', () => {
    const { diagram, geometry } = fixture('correct')
    geometry.routes.dc = {
      points: [
        { x: 200, y: 170 },
        { x: 300, y: 170 },
        { x: 300, y: 20 },
        { x: 390, y: 20 },
      ],
    }

    expect(checkLayout(diagram, geometry).metrics).toEqual({
      crossings: 1,
      bends: 2,
      labelsOnArrows: 1,
      area: 600 * 240,
    })
  })

  it('checks 40 components and 60 connections in less than 50 ms', () => {
    const { diagram, geometry } = grid()
    // the best of several: one time alone also measures what else the computer does
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now()
      checkLayout(diagram, geometry)
      return performance.now() - start
    })

    expect(Math.min(...times)).toBeLessThan(50)
  })
})

/** 40 components in 5 columns, and 60 arrows of 6 points. */
function grid(): Pick<Fixture, 'diagram' | 'geometry'> {
  const components = Array.from({ length: 40 }, (_, index) => ({ id: `c${index}`, name: 'X' }))
  const connections = Array.from({ length: 60 }, (_, index) => ({
    id: `r${index}`,
    from: `c${index % 40}`,
    to: `c${(index * 7 + 1) % 40}`,
    label: 'X',
  }))
  const at = (index: number) => ({ x: (index % 5) * 300, y: Math.floor(index / 5) * 120 })
  return {
    diagram: { components, connections },
    geometry: {
      revision: 1,
      bounds: { x: 0, y: 0, w: 1500, h: 960 },
      boxes: Object.fromEntries(
        components.map(({ id }, index) => [id, { ...at(index), w: 184, h: 60 }]),
      ),
      groups: {},
      routes: Object.fromEntries(
        connections.map(({ id }, index) => [
          id,
          {
            points: Array.from({ length: 6 }, (_, step) => ({
              x: 190 + index + Math.ceil(step / 2) * 100,
              y: 60 + index + Math.floor(step / 2) * 100,
            })),
            label: { rect: { x: index * 20, y: 80, w: 16, h: 16 }, lines: ['X'] },
          },
        ]),
      ),
      text: Object.fromEntries(
        components.map(({ id }) => [id, { name: ['X'], subtitle: [], cut: false }]),
      ),
    },
  }
}
