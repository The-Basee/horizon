import { expect, it } from 'vitest'
import type { ImportedAsset } from '@/ipc'
import { lineUp } from '@/test/fake-layout'
import { hintOf, MOST_COMPONENTS, operationsFor, targetAt } from './drop-target'

const diagram = { components: [{ id: 'web', name: 'Web' }], groups: [{ id: 's', name: 'Server' }] }
const geometry = lineUp(diagram, 1)

/** An item on the screen at half its size, 100 from the top. */
function node(id: string, height: number) {
  const element = document.createElement('div')
  element.className = 'react-flow__node'
  element.dataset.id = id
  element.getBoundingClientRect = () => ({ top: 100, height: height / 2 }) as DOMRect
  return element.appendChild(document.createElement('svg'))
}
const images = (count: number): ImportedAsset[] =>
  Array.from({ length: count }, (_, n) => ({
    key: `project:${n}`,
    name: `Image ${n}`,
    has_other_font: false,
    was_there: false,
  }))

it('finds what is under the pointer', () => {
  const empty = targetAt(document.body, 0, geometry)
  const component = targetAt(node('web', 60), 110, geometry)
  const title = targetAt(node('s', 110), 110, geometry)
  const inside = targetAt(node('s', 110), 140, geometry)

  expect(empty).toEqual({ kind: 'components', group: null })
  expect(component).toEqual({ kind: 'icon', op: 'update_component', id: 'web' })
  expect(title).toEqual({ kind: 'icon', op: 'update_group', id: 's' })
  expect(inside).toEqual({ kind: 'components', group: 's' })
  expect([empty, component, title, inside].map((target) => hintOf(target, diagram))).toEqual([
    'Drop to add to the diagram',
    'Drop to change the icon of Web',
    'Drop to change the icon of Server',
    'Drop to add to Server',
  ])
})

it('changes one icon, or adds a component for each image up to the limit', () => {
  const inside = { kind: 'components', group: 's' } as const

  expect(operationsFor({ kind: 'icon', op: 'update_group', id: 's' }, images(2))).toEqual([
    { op: 'update_group', target: 's', patch: { icon: 'project:0' } },
  ])
  expect(operationsFor(inside, images(2))).toMatchObject([
    { op: 'add_component', name: 'Image 0', icon: 'project:0', group: 's' },
    { op: 'add_component', name: 'Image 1', icon: 'project:1', group: 's' },
  ])
  expect(operationsFor(inside, images(MOST_COMPONENTS))).toHaveLength(MOST_COMPONENTS)
  expect(operationsFor(inside, images(MOST_COMPONENTS + 1))).toEqual([])
  expect(operationsFor(inside, [])).toEqual([])
})
