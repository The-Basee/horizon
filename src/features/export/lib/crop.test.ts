import { expect, it } from 'vitest'
import type { Diagram, Mark } from '@/ipc'
import { lineUp } from '@/test/fake-layout'
import { crop } from './crop'

const diagram: Diagram = {
  title: 'Shop',
  groups: [
    { id: 'cloud', name: 'Cloud' },
    { id: 'data', name: 'Data', group: 'cloud' },
    { id: 'other', name: 'Other' },
  ],
  components: [
    { id: 'web', name: 'Web' },
    { id: 'api', name: 'API' },
    { id: 'db', name: 'DB', group: 'data' },
    { id: 'mail', name: 'Mail' },
  ],
  connections: [
    { id: 'web-api', from: 'web', to: 'api' },
    { id: 'api-db', from: 'api', to: 'db' },
    { id: 'api-mail', from: 'api', to: 'mail' },
  ],
}
const color = 'slate' as const
const point = { x: 0, y: 0 }
const arrow = (id: string, from: string, to: string): Mark => ({
  id,
  color,
  shape: {
    type: 'arrow',
    line: 'straight',
    start: point,
    bend: point,
    end: point,
    from: { id: from, at: point },
    to: { id: to, at: point },
  },
})
const marks: Mark[] = [
  { id: 'note', color, shape: { type: 'text', at: point, text: 'Hi' } },
  arrow('inside', 'api', 'db'),
  arrow('outside', 'api', 'mail'),
]
const picture = { diagram, geometry: lineUp(diagram, 1), marks }
const ids = (items: { id: string }[] = []) => items.map(({ id }) => id)

it('crop_keeps_positions: only the bounds change', () => {
  const { geometry } = crop(picture, ['api', 'mail'])

  expect(geometry).toEqual({ ...picture.geometry, bounds: { x: 300, y: 0, w: 784, h: 60 } })
})

it('crop_drops_half_connections, and counts them', () => {
  const cropped = crop(picture, ['web', 'api', 'db'])

  expect(ids(cropped.diagram.components)).toEqual(['web', 'api', 'db'])
  expect(ids(cropped.diagram.connections)).toEqual(['web-api', 'api-db'])
  // the groups around DB, and no other
  expect(ids(cropped.diagram.groups)).toEqual(['cloud', 'data'])
  expect(ids(cropped.marks)).toEqual(['inside'])
  expect(cropped.leftOut).toBe(1)
})

it('takes a group with what it holds, and a mark alone', () => {
  expect(ids(crop(picture, ['cloud']).diagram.components)).toEqual(['db'])

  const alone = crop(picture, ['note'])
  expect(ids(alone.marks)).toEqual(['note'])
  expect(alone.diagram.components).toEqual([])
  expect(alone.leftOut).toBe(0)
})
