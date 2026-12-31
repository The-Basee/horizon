import type { Point } from '@/ipc'
import { segmentsOf } from '../layout/shapes.ts'

/** The size of a head, as those that a person draws, and the space between its tip and the item. */
const HEAD = { length: 14, halfWidth: 6, gap: 2 }

type Heads = { atStart: boolean; atEnd: boolean }

/** The line and the heads of an arrow, as the `d` of two paths. `heads` is empty without a head. */
export function arrowPath(points: Point[], { atStart, atEnd }: Heads, radius: number) {
  const segments = segmentsOf(points).filter(({ a, b }) => a.x !== b.x || a.y !== b.y)
  const first = segments[0]
  const last = segments.at(-1)
  if (!first || !last) return { line: '', heads: '' }

  // two heads share one segment, or stay out of the corner between them
  const reach = HEAD.gap + HEAD.length
  const turns = atStart && atEnd ? segments.length - 1 : undefined
  const room = turns === 0 ? 2 * (reach + 1) : reach + (turns === 1 ? HEAD.halfWidth : 1)
  const start = atStart ? headOf(first.b, first.a, room) : undefined
  const end = atEnd ? headOf(last.a, last.b, room) : undefined
  const corners = segments.slice(1).map(({ a }) => a)
  return {
    line: roundedPath([start?.tip ?? first.a, ...corners, end?.tip ?? last.b], radius),
    heads: [start, end].flatMap((head) => (head ? [head.path] : [])).join(''),
  }
}

/** The head at `to`, for a line that comes from `from`. Smaller when the line is shorter than `room`. */
function headOf(from: Point, to: Point, room: number) {
  const length = distance(from, to)
  const scale = Math.min(1, length / room)
  const x = (to.x - from.x) / length
  const y = (to.y - from.y) / length
  const back = (by: number, aside = 0): Point => ({
    x: to.x - (x * by + y * aside) * scale,
    y: to.y - (y * by - x * aside) * scale,
  })
  const tip = back(HEAD.gap)
  const sides = [HEAD.halfWidth, -HEAD.halfWidth].map((aside) =>
    back(HEAD.gap + HEAD.length, aside),
  )
  const [left = tip, right = tip] = sides
  return { tip, path: `M${at(left)}L${at(tip)}L${at(right)}` }
}

/** A curve at each corner, smaller when a segment is shorter than two of them. */
function roundedPath(points: Point[], radius: number): string {
  return points
    .map((point, index) => {
      const before = points[index - 1]
      const after = points[index + 1]
      if (!before) return `M${at(point)}`
      if (!after) return `L${at(point)}`
      const room = Math.min(radius, distance(before, point) / 2, distance(point, after) / 2)
      return `L${at(towards(point, before, room))}Q${at(point)} ${at(towards(point, after, room))}`
    })
    .join('')
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function towards(from: Point, to: Point, by: number): Point {
  const part = by / (distance(from, to) || 1)
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }
}

function at({ x, y }: Point): string {
  return `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`
}
