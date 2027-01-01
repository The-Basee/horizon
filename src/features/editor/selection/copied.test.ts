import { expect, it } from 'vitest'
import type { Diagram, Mark } from '@/ipc'
import { lineUp } from '@/test/fake-layout'
import { copyOf, pastedItems, pasteMarks, pasteOperations, textOf } from './copied'
import { nearest } from './nearest'

const DIAGRAM: Diagram = {
  components: [
    { id: 'a', name: 'A', pin: { x: 1, y: 1 } },
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ],
  connections: [
    { id: 'ab', from: 'a', to: 'b', kind: 'async' },
    { id: 'bc', from: 'b', to: 'c' },
  ],
}
function copy(selection: string[], marks: Mark[] = []) {
  const copied = copyOf(DIAGRAM, selection, marks, [])
  if (!copied) throw new Error('nothing was copied')
  return copied
}

it('copy_inner_connections_only', () => {
  expect(copy(['a', 'b']).connections.map(({ id }) => id)).toEqual(['ab'])
  expect(copy(['c']).connections).toEqual([])
  expect(copyOf(DIAGRAM, ['bc'], [], [])).toBeNull()
})

it('paste_new_ids: the operations name nothing that was there, and have no place', () => {
  const copied = copy(['a', 'b'])
  expect(textOf(copied)).toBe('A\nB')
  const operations = pasteOperations(copied)
  expect(operations).toEqual([
    { op: 'add_component', ref: 'copy-a', name: 'A' },
    { op: 'add_component', ref: 'copy-b', name: 'B' },
    { op: 'connect', from: 'copy-a', to: 'copy-b', kind: 'async' },
  ])
  expect(pastedItems(copied, { 'copy-a': 'x', 'copy-b': 'y' })).toEqual(['x', 'y'])
})

it('pastes an arrow that holds on to the copies only', () => {
  const at = { x: 0, y: 0 }
  const arrow: Mark = {
    id: 'arrow',
    color: 'slate',
    shape: {
      type: 'arrow',
      line: 'straight',
      start: at,
      bend: at,
      end: at,
      from: { id: 'c', at },
      to: { id: 'gone', at },
    },
  }
  const [pasted] = pasteMarks(copy(['c'], [arrow]), { 'copy-c': 'new' })
  expect(pasted?.id).not.toBe('arrow')
  expect(pasted?.shape).toMatchObject({ from: { id: 'new' }, to: null, start: { x: 24, y: 24 } })
})

it('finds the nearest item in the way of the arrow, within 45 degrees', () => {
  const diagram: Diagram = {
    components: ['a', 'b', 'c'].map((id) => ({ id, name: id })),
  }
  // in a line, 300 apart, and the third one moved under the first
  const geometry = lineUp(diagram, 1)
  const picture = {
    diagram,
    geometry: { ...geometry, boxes: { ...geometry.boxes, c: { x: 0, y: 200, w: 184, h: 60 } } },
  }
  expect(nearest(picture, 'a', 'ArrowRight')).toBe('b')
  expect(nearest(picture, 'b', 'ArrowLeft')).toBe('a')
  expect(nearest(picture, 'a', 'ArrowDown')).toBe('c')
  expect(nearest(picture, 'a', 'ArrowUp')).toBeNull()
  expect(nearest(picture, undefined, 'ArrowUp')).toBe('a')
})
