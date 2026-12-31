import { describe, expect, it } from 'vitest'
import type { Point } from '@/ipc'
import { arrowPath } from './arrow-path.ts'

const points = (...list: [number, number][]): Point[] => list.map(([x, y]) => ({ x, y }))
const none = { atStart: false, atEnd: false }
const both = { atStart: true, atEnd: true }

/** The x of every point of a path made of `M` and `L`. */
const xs = (path: string) => [...path.matchAll(/[ML](\S+)/g)].map(([, x]) => Number(x))

describe('the corners', () => {
  const corner = (length: number) => points([0, 0], [length, 0], [length, 50])

  it('are round', () => {
    expect(arrowPath(corner(50), none, 10).line).toBe('M0 0L40 0Q50 0 50 10L50 50')
  })

  it('are smaller when a segment is too short for them', () => {
    expect(arrowPath(corner(8), none, 10).line).toBe('M0 0L4 0Q8 0 8 4L8 50')
  })
})

describe('the heads', () => {
  it('end 2 px before the item, with the line', () => {
    const { line, heads } = arrowPath(points([0, 0], [100, 0]), { ...none, atEnd: true }, 10)

    expect(line).toBe('M0 0L98 0')
    expect(heads).toBe('M84 6L98 0L84 -6')
  })

  it('are at both ends of a two-way arrow', () => {
    expect(xs(arrowPath(points([0, 0], [100, 0]), both, 10).heads)).toEqual([16, 2, 16, 84, 98, 84])
  })

  it.each([1, 4, 10, 17])('get smaller and never overlap on %s px', (length) => {
    const places = xs(arrowPath(points([0, 0], [length, 0]), both, 10).heads)

    expect(Math.max(...places.slice(0, 3))).toBeLessThan(Math.min(...places.slice(3)))
  })

  it.each([
    [9, 9],
    [9, 40],
    [5, 12],
    [14, 3],
  ])('do not cross around a corner between %s and %s px', (across, down) => {
    const { heads } = arrowPath(points([0, 0], [across, 0], [across, down]), both, 10)
    const [first = [], second = []] = heads
      .split('M')
      .slice(1)
      .map((head) => head.split('L').map((place) => place.split(' ').map(Number)))

    const isApart = [0, 1].some((axis) => {
      const [a, b] = [first, second].map((head) => head.map((place) => place[axis] ?? Number.NaN))
      return a && b && (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a))
    })
    expect(isApart).toBe(true)
  })

  it('are left out when the arrow has no length', () => {
    expect(arrowPath(points([5, 5], [5, 5]), both, 10)).toEqual({ line: '', heads: '' })
  })
})
