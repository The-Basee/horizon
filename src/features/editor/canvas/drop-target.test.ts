import { expect, it } from 'vitest'
import type { ImportedAsset } from '@/ipc'
import { hintOf, MOST_COMPONENTS, operationsFor, targetAt } from './drop-target'

const diagram = { components: [{ id: 'web', name: 'Web' }] }

const images = (count: number): ImportedAsset[] =>
  Array.from({ length: count }, (_, n) => ({
    key: `project:${n}`,
    name: `Image ${n}`,
    has_other_font: false,
    was_there: false,
  }))

it('finds what is under the pointer', () => {
  const node = document.createElement('div')
  node.className = 'react-flow__node'
  node.dataset.id = 'web'
  const empty = targetAt(document.body)
  const component = targetAt(node.appendChild(document.createElement('svg')))

  expect(empty).toEqual({ kind: 'components' })
  expect(component).toEqual({ kind: 'icon', id: 'web' })
  expect(hintOf(empty, diagram)).toBe('Drop to add to the diagram')
  expect(hintOf(component, diagram)).toBe('Drop to change the icon of Web')
})

it('changes one icon, or adds a component for each image up to the limit', () => {
  const board = { kind: 'components' } as const

  expect(operationsFor({ kind: 'icon', id: 'web' }, images(2))).toEqual([
    { op: 'update_component', target: 'web', patch: { icon: 'project:0' } },
  ])
  expect(operationsFor(board, images(2))).toMatchObject([
    { op: 'add_component', name: 'Image 0', icon: 'project:0' },
    { op: 'add_component', name: 'Image 1', icon: 'project:1' },
  ])
  expect(operationsFor(board, images(MOST_COMPONENTS))).toHaveLength(MOST_COMPONENTS)
  expect(operationsFor(board, images(MOST_COMPONENTS + 1))).toEqual([])
  expect(operationsFor(board, [])).toEqual([])
})
