import { expect, it } from 'vitest'
import type { Diagram, Mark } from '@/ipc'
import { lineUp } from '@/test/fake-layout'
import { copyOf, fits, pastedItems, pasteMarks, pasteOperations, targetOf, textOf } from './copied'
import { nearest } from './nearest'

const DIAGRAM: Diagram = {
  groups: [
    { id: 'inner', name: 'Inner', group: 'outer' },
    { id: 'outer', name: 'Outer' },
  ],
  components: [
    { id: 'a', name: 'A', group: 'inner', pin: { x: 1, y: 1 } },
    { id: 'b', name: 'B', group: 'outer' },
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

it('counts a member once when its group is selected too', () => {
  const copied = copy(['outer', 'a'])
  expect(copied.components.map(({ id }) => id)).toEqual(['a', 'b'])
  // a group before what is in it, so that a batch can name it
  expect(copied.groups.map(({ id }) => id)).toEqual(['outer', 'inner'])
  expect(textOf(copied)).toBe('Outer\nInner\nA\nB')
})

it('paste_new_ids: the operations name nothing that was there, and have no place', () => {
  const operations = pasteOperations(copy(['outer']), 'target')
  expect(operations).toEqual([
    { op: 'add_group', ref: 'copy-outer', name: 'Outer', group: 'target' },
    { op: 'add_group', ref: 'copy-inner', name: 'Inner', group: 'copy-outer' },
    { op: 'add_component', ref: 'copy-a', name: 'A', group: 'copy-inner' },
    { op: 'add_component', ref: 'copy-b', name: 'B', group: 'copy-outer' },
    { op: 'connect', from: 'copy-a', to: 'copy-b', kind: 'async' },
  ])
  expect(pastedItems(copy(['outer']), { 'copy-outer': 'new', 'copy-a': 'x' })).toEqual(['new'])
})

it('pastes beside a group that was copied, and inside another one', () => {
  const inner = copy(['inner'])
  expect(targetOf(inner, DIAGRAM, ['inner'])).toBe('outer')
  expect(targetOf(copy(['c']), DIAGRAM, ['inner'])).toBe('inner')
  expect(targetOf(copy(['c']), DIAGRAM, ['a', 'c'])).toBeNull()
  expect(fits(inner, DIAGRAM, 'inner')).toBe(true)
  const deep = ['1', '2', '3', '4', '5'].map((id, index) => ({
    id,
    name: id,
    group: index ? `${index}` : null,
  }))
  expect(fits(inner, { groups: deep }, '5')).toBe(false)
  expect(fits(copy(['c']), { groups: deep }, '5')).toBe(true)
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
    groups: [{ id: 'g', name: 'G' }],
  }
  // in a line, 300 apart, and the group under the first one
  const picture = { diagram, geometry: lineUp(diagram, 1) }
  expect(nearest(picture, 'a', 'ArrowRight')).toBe('b')
  expect(nearest(picture, 'c', 'ArrowLeft')).toBe('b')
  expect(nearest(picture, 'a', 'ArrowDown')).toBe('g')
  expect(nearest(picture, 'a', 'ArrowUp')).toBeNull()
  expect(nearest(picture, undefined, 'ArrowUp')).toBe('a')
})
