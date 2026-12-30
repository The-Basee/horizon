import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { place } from './place'
import { pathOf, route } from './route'

const component = (id: string, group?: string) => ({ id, name: id, group })
const connection = (from: string, to: string) => ({ id: `${from}-${to}`, from, to })

const at = (diagram: Diagram) => {
  const { cells } = place(diagram)
  return Object.fromEntries([...cells].map(([id, { column, row }]) => [id, [column, row]]))
}

it('puts what calls before what is called, and the groups of one column under each other', () => {
  const diagram: Diagram = {
    groups: [
      { id: 'server', name: 'Server' },
      { id: 'inside', name: 'Inside', group: 'server' },
      { id: 'data', name: 'Data' },
      { id: 'external', name: 'External' },
    ],
    components: [
      component('web'),
      component('api', 'server'),
      component('worker', 'inside'),
      component('db', 'data'),
      component('stripe', 'external'),
    ],
    connections: [
      connection('web', 'api'),
      connection('api', 'worker'),
      connection('api', 'db'),
      connection('worker', 'stripe'),
      connection('server', 'stripe'),
    ],
  }

  expect(at(diagram)).toEqual({
    web: [0, 0],
    api: [1, 0],
    worker: [1, 1],
    db: [2, 0],
    stripe: [2, 1],
  })
  expect(place(diagram).groups.map(({ group, row, rows }) => [group.id, row, rows])).toEqual([
    ['server', 0, 2],
    ['data', 0, 1],
    ['external', 1, 1],
  ])
})

it('ends on a loop, and leaves no empty column', () => {
  const diagram: Diagram = {
    components: ['a', 'b', 'c'].map((id) => component(id)),
    connections: [connection('a', 'b'), connection('b', 'c'), connection('c', 'a')],
  }

  const { columns, cells } = place(diagram)

  expect(columns).toBe(new Set([...cells.values()].map(({ column }) => column)).size)
})

it('has nothing to place in an empty diagram', () => {
  expect(place({})).toMatchObject({ columns: 0, rows: 0, groups: [] })
})

const sizes = { width: 10, height: 10, columnStep: 30, rowStep: 20, turn: 5, radius: 2 }

it.each([
  ['straight', [0, 0], [1, 0], 'M10 5L30 5'],
  ['down', [0, 0], [0, 1], 'M5 10L5 20'],
  ['with a turn', [0, 0], [1, 1], 'M10 5L13,5 Q15 5 15,7L15,23 Q15 25 17,25L30 25'],
] as const)('draws a line %s', (_, [column, row], [toColumn, toRow], path) => {
  const points = route({ column, row }, { column: toColumn, row: toRow }, sizes)

  expect(pathOf(points, sizes.radius)).toBe(path)
})
