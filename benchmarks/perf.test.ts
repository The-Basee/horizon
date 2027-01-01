import { expect, it } from 'vitest'
import { median, problems } from '../perf/compare.mjs'
import { diagramOf, operationsFor } from '../perf/diagram.mjs'

const saved = { calculation: 100, values: { start: 1200, open40: 200, search: 20, pan100: 60 } }
const withValues = (values: object, calculation = 100) => ({
  calculation,
  values: { ...saved.values, ...values },
})

it('perf_detects_regression: a wait of 500 ms fails', () => {
  expect(problems(withValues({}), saved)).toEqual([])
  expect(problems(withValues({ open40: 700 }), saved)).toEqual([
    'Open 40 components, saved layout: 700 ms, it was 200',
  ])
})

it('fails over 25 %, and not before', () => {
  expect(problems(withValues({ start: 1500 }), saved)).toEqual([])
  expect(problems(withValues({ start: 1501 }), saved)).toHaveLength(1)
  expect(problems(withValues({ pan100: 47 }), { ...saved, values: { pan100: 50 } })).toHaveLength(1)
})

it('fails over a limit without a saved value', () => {
  expect(problems(withValues({ start: 2001, pan100: 49 }), undefined)).toEqual([
    'Start to usable Home: 2001 ms, the limit is 2000',
    'Move around, 100 components: 49 frames/s, the limit is 50',
  ])
})

it('compares a server only with itself', () => {
  const slow = withValues({ pan100: 30 })
  expect(problems(slow, undefined, { isReference: false })).toEqual([])
  expect(problems(slow, saved, { isReference: false })).toHaveLength(1)
})

it('allows a slower computer its time, and asks no more of a faster one', () => {
  expect(problems(withValues({ open40: 400 }, 200), saved)).toEqual([])
  expect(problems(withValues({ open40: 700 }, 200), saved)).toHaveLength(1)
  expect(problems(withValues({ open40: 240 }, 50), saved)).toEqual([])
  // a server only: the laptop has a limit for its frames
  const server = { isReference: false }
  expect(problems(withValues({ pan100: 30 }, 200), saved, server)).toEqual([])
  expect(problems(withValues({ pan100: 20 }, 200), saved, server)).toHaveLength(1)
})

it('does not count less than a frame', () => {
  expect(problems(withValues({ search: 36 }), saved)).toEqual([])
  expect(problems(withValues({ search: 38 }), saved)).toHaveLength(1)
})

it('takes the middle value', () => {
  expect(median([5, 1, 900, 3, 2])).toBe(3)
  expect(median([1, 3])).toBe(2)
})

it('makes a diagram of any size, each item after the group that holds it', () => {
  for (const count of [40, 100, 500]) {
    const { items, connections } = operationsFor(count)
    expect(items.filter(({ op }) => op === 'add_component')).toHaveLength(count)
    const refs = [...items, ...connections].map(({ ref }) => ref)
    expect(new Set(refs).size).toBe(refs.length)
    const { groups, components } = diagramOf({ items, connections })
    expect([...groups, ...components]).toHaveLength(items.length)
    const known = new Set<string>()
    for (const { ref, group } of items) {
      if (group) expect(known).toContain(group)
      known.add(ref)
    }
    for (const { from, to } of connections) expect([from, to].every((it) => known.has(it))).toBe(true)
  }
})
