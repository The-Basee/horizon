import { expect, it } from 'vitest'
import type { Diagram } from '@/ipc'
import { deletedIn, textOf, type Work, withBatch } from './changes'

const CLAUDE = 'agent:claude-code'
const DIAGRAM: Diagram = {
  components: ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => ({ id: name.toLowerCase(), name })),
}
/** Batches, each with its time in seconds. */
function after(...batches: [actor: string, seconds: number, ids: string[], isAway?: boolean][]) {
  return batches.reduce<Work[]>(
    (works, [actor, seconds, ids, isAway = false], revision) =>
      withBatch(works, { actor, revision, ids, at: seconds * 1000, isAway }, DIAGRAM),
    [],
  )
}

it('groups_batches: those of one agent within 10 seconds of the last one', () => {
  const works = after([CLAUDE, 0, ['a', 'b']], [CLAUDE, 9, ['b', 'c']], [CLAUDE, 18, ['d']])
  expect(works).toHaveLength(1)
  expect(works[0]).toMatchObject({ batches: 3, canUndo: true })
  expect(works.map(textOf)).toEqual(['Claude Code changed 4 items'])

  const later = after([CLAUDE, 0, ['a']], [CLAUDE, 11, ['b']])
  expect(later).toMatchObject([{ batches: 1, ids: ['b'] }])
  expect(later.map(textOf)).toEqual(['Claude Code changed 1 item'])
})

it('has one message for each agent, and only the last one can be undone', () => {
  const works = after([CLAUDE, 0, ['a']], ['agent:cursor-vscode', 1, ['b']])
  expect(works).toMatchObject([
    { by: 'Claude Code', canUndo: false },
    { by: 'Cursor', canUndo: true },
  ])
  // its batches are not the last ones together
  expect(after([CLAUDE, 0, ['a']], ['agent:x', 1, ['b']], [CLAUDE, 2, ['c']]).at(-1)).toMatchObject(
    {
      batches: 2,
      canUndo: false,
    },
  )
})

it('undo_hidden_after_user_change', () => {
  expect(after([CLAUDE, 0, ['a']], ['user', 1, ['b']])).toMatchObject([{ canUndo: false }])
  expect(after([CLAUDE, 0, ['a']], ['user', 1, ['b']], [CLAUDE, 2, ['c']])).toMatchObject([
    { batches: 2, canUndo: false },
  ])
  expect(after(['user', 0, ['a']])).toEqual([])
})

it('deleted_are_counted, and at most five are named', () => {
  const [work] = after([CLAUDE, 0, ['a', 'b', 'c', 'd', 'e', 'f', 'arrow']], [CLAUDE, 1, ['g']])
  if (!work) throw new Error('no message')
  expect(textOf(work)).toBe('Claude Code changed 8 items')
  expect(deletedIn(work, DIAGRAM)).toBeNull()
  expect(deletedIn(work, { components: [{ id: 'a', name: 'New name' }] })).toBe(
    'Deleted: G, B, C, D, E and 1 more',
  )
  expect(deletedIn(work, { components: DIAGRAM.components?.slice(1) ?? [] })).toBe('Deleted: A')
})

it('keeps together all that came while the window was hidden', () => {
  const works = after([CLAUDE, 0, ['a'], true], [CLAUDE, 600, ['b'], true])
  expect(works.map(textOf)).toEqual(['Changes while you were away: Claude Code changed 2 items'])
})

it('says that the diagram changed when only its title did', () => {
  expect(after([CLAUDE, 0, []]).map(textOf)).toEqual(['Claude Code changed the diagram'])
})
