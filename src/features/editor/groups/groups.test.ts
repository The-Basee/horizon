import { expect, it } from 'vitest'
import type { Diagram, Group } from '@/ipc'
import type { Geometry } from '@/layout'
import { lineUp } from '@/test/fake-layout'
import { groupOperations, isInLimit } from './make-group'
import { newGroups } from './new-groups'

/** Cloud holds Server and the queue, and Server holds the API. The site is in no group. */
const DIAGRAM: Diagram = {
  groups: [
    { id: 'cloud', name: 'Cloud' },
    { id: 'server', name: 'Server', group: 'cloud', color: 'slate' },
  ],
  components: [
    { id: 'api', name: 'API', group: 'server' },
    { id: 'queue', name: 'Queue', group: 'cloud' },
    { id: 'site', name: 'Site' },
  ],
}
const GEOMETRY: Geometry = {
  ...lineUp(DIAGRAM, 1),
  boxes: {
    api: { x: 40, y: 60, w: 184, h: 60 },
    queue: { x: 40, y: 300, w: 184, h: 60 },
    site: { x: 900, y: 0, w: 184, h: 60 },
  },
  groups: {
    cloud: { frame: { x: 0, y: 0, w: 600, h: 400 }, title: { x: 0, y: 0, w: 9, h: 9 } },
    server: { frame: { x: 20, y: 20, w: 240, h: 140 }, title: { x: 0, y: 0, w: 9, h: 9 } },
  },
}
const PICTURE = { diagram: DIAGRAM, geometry: GEOMETRY }
const IN_SERVER = { x: 250, y: 150 }
const IN_CLOUD = { x: 500, y: 200 }
const OUTSIDE = { x: 800, y: 200 }

it('common_parent: a new group is in the closest one that holds every item', () => {
  expect(groupOperations(DIAGRAM, ['api', 'queue'])).toEqual([
    { op: 'add_group', ref: 'group', name: 'Group', group: 'cloud', color: 'blue' },
    { op: 'move_to_group', target: 'api', group: 'group' },
    { op: 'move_to_group', target: 'queue', group: 'group' },
  ])
  expect(groupOperations(DIAGRAM, ['api', 'site'])[0]).toMatchObject({ group: null })
  expect(groupOperations(DIAGRAM, ['api'])[0]).toMatchObject({ group: 'server', color: 'slate' })
})

it('selected_parent_and_child: a member goes with its group', () => {
  expect(groupOperations(DIAGRAM, ['server', 'api']).slice(1)).toEqual([
    { op: 'move_to_group', target: 'server', group: 'group' },
  ])
  // a connection is not in a group
  expect(groupOperations(DIAGRAM, ['link'])).toEqual([])
})

it('free_color: the first one that no group beside has, or else the least used', () => {
  const colors = ['slate', 'blue', 'green', 'amber', 'red', 'violet', 'pink', 'teal'] as const
  const beside = (used: readonly Group['color'][]) => ({
    ...DIAGRAM,
    groups: used.map((color, index) => ({ id: `${index}`, name: 'Other', color })),
    components: [{ id: 'site', name: 'Site' }],
  })

  expect(groupOperations(beside(['slate', 'green']), ['site'])[0]).toMatchObject({ color: 'blue' })
  expect(groupOperations(beside([...colors, 'slate', 'blue']), ['site'])[0]).toMatchObject({
    color: 'green',
  })
})

it('depth_limit: groups are 5 levels deep at most', () => {
  const groups = Array.from({ length: 5 }, (_, n) => ({
    id: `g${n}`,
    name: 'Level',
    group: n ? `g${n - 1}` : null,
  }))
  const deep: Diagram = {
    groups: [...groups, { id: 'other', name: 'Other' }],
    components: [
      { id: 'in4', name: 'A', group: 'g3' },
      { id: 'in5', name: 'B', group: 'g4' },
    ],
  }

  expect(isInLimit(deep, ['in4'], 'g3', 1)).toBe(true)
  expect(isInLimit(deep, ['in5'], 'g4', 1)).toBe(false)
  // the first level goes down with the four that it holds
  expect(isInLimit(deep, ['g0'], null, 1)).toBe(false)
  expect(isInLimit(deep, ['g1'], 'other')).toBe(true)
  expect(isInLimit(deep, ['g0'], 'other')).toBe(false)
  expect(isInLimit(deep, ['in4'], 'g4')).toBe(true)
})

it('drop_uses_pointer: the innermost group under it, and not where the box is', () => {
  expect(newGroups(PICTURE, ['site'], IN_SERVER)).toEqual([{ id: 'site', group: 'server' }])
  expect(newGroups(PICTURE, ['site'], IN_CLOUD)).toEqual([{ id: 'site', group: 'cloud' }])
  expect(newGroups(PICTURE, ['api'], OUTSIDE)).toEqual([{ id: 'api', group: null }])
  // with the keys, where the middle is
  expect(newGroups(PICTURE, ['site'], null)).toEqual([])
})

it('moves all that is dragged, but only when the item that is held changes its group', () => {
  expect(newGroups(PICTURE, ['site', 'queue'], IN_SERVER)).toEqual([
    { id: 'queue', group: 'server' },
    { id: 'site', group: 'server' },
  ])
  expect(newGroups(PICTURE, ['queue', 'site'], IN_CLOUD)).toEqual([])
})

it('nests a group, but never in itself or in what it holds', () => {
  expect(newGroups(PICTURE, ['server'], OUTSIDE)).toEqual([{ id: 'server', group: null }])
  // held by its member: the whole group is what moves
  expect(newGroups(PICTURE, ['api', 'server'], OUTSIDE)).toEqual([{ id: 'server', group: null }])
  expect(newGroups(PICTURE, ['cloud'], IN_SERVER)).toEqual([])
})

it('keeps an item out of a group that it is connected to', () => {
  const connections = [{ id: 'link', from: 'api', to: 'other' }]
  const other = { id: 'other', name: 'Other' }
  const diagram = { ...DIAGRAM, groups: [...(DIAGRAM.groups ?? []), other], connections }
  const frame = { x: 700, y: 100, w: 200, h: 200 }
  const groups = { ...GEOMETRY.groups, other: { frame, title: frame } }

  const picture = { diagram, geometry: { ...GEOMETRY, groups } }
  expect(newGroups(picture, ['api'], OUTSIDE)).toEqual([])
  // nor inside the group that holds it
  expect(newGroups(picture, ['server'], OUTSIDE)).toEqual([])
  expect(newGroups(picture, ['queue'], OUTSIDE)).toEqual([{ id: 'queue', group: 'other' }])
})
