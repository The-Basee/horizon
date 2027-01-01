import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { layoutInNode } from '../../../../benchmarks/layout'
import { marksOfGroups, placesWithoutGroups } from './old-groups'

it('makes a rectangle with a name of each group, the outer one first, and an arrow of its connections', async () => {
  const diagram: Diagram = {
    groups: [
      { id: 'inner', name: 'Server', group: 'outer', color: 'green' },
      { id: 'outer', name: 'Cloud' },
    ],
    components: [
      { id: 'api', name: 'API', group: 'inner' },
      { id: 'web', name: 'Web' },
    ],
    connections: [
      { id: 'kept', from: 'web', to: 'api' },
      { id: 'drawn', from: 'web', to: 'outer', label: 'HTTPS' },
    ],
  }
  const geometry = await layoutInNode(diagram, 1)
  const { frame } = geometry.groups.inner ?? { frame: { x: 0, y: 0, w: 0, h: 0 } }

  const marks = marksOfGroups({ diagram, geometry })

  expect(marks.map(({ shape }) => (shape.type === 'text' ? shape.text : shape.type))).toEqual([
    'figure',
    'Cloud',
    'figure',
    'Server',
    'arrow',
    'HTTPS',
  ])
  expect(marks[2]).toMatchObject({
    id: 'inner',
    color: 'green',
    shape: {
      form: 'rectangle',
      start: { x: Math.round(frame.x), y: Math.round(frame.y) },
      end: { x: Math.round(frame.x + frame.w), y: Math.round(frame.y + frame.h) },
    },
  })
  const places = placesWithoutGroups({ diagram, geometry })
  expect(places).toMatchObject({ revision: 2, groups: {}, boxes: geometry.boxes })
  expect(Object.keys(places.routes)).toEqual(['kept'])
  expect(marks[4]?.shape).toMatchObject({ from: { id: 'web' }, to: { id: 'outer' } })
})
