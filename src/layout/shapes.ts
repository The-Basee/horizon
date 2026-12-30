import type { Point } from '@/ipc'
import type { Rect } from './types.ts'

export type Segment = { a: Point; b: Point }

/** Coordinates can have decimals: a difference up to this one is not a difference, in pixels. */
export const TOLERANCE = 0.5

export function grow(rect: Rect, by: number): Rect {
  return { x: rect.x - by, y: rect.y - by, w: rect.w + 2 * by, h: rect.h + 2 * by }
}

/** Touching is not overlapping. */
export function overlaps(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > TOLERANCE && h > TOLERANCE && w * h > 1
}

export function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x - TOLERANCE &&
    inner.y >= outer.y - TOLERANCE &&
    inner.x + inner.w <= outer.x + outer.w + TOLERANCE &&
    inner.y + inner.h <= outer.y + outer.h + TOLERANCE
  )
}

export function union(rects: Rect[]): Rect {
  if (rects.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  return {
    x,
    y,
    w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x,
    h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y,
  }
}

export function segmentsOf(points: Point[]): Segment[] {
  return points.slice(1).flatMap((b, index) => {
    const a = points[index]
    return a ? [{ a, b }] : []
  })
}

export function boxOf({ a, b }: Segment): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  }
}

/** The segment has a point strictly inside the rectangle (Liang-Barsky). */
export function enters({ a, b }: Segment, rect: Rect): boolean {
  if (rect.w <= 0 || rect.h <= 0) return false
  let from = 0
  let to = 1
  const sides = [
    [a.x - b.x, a.x - rect.x],
    [b.x - a.x, rect.x + rect.w - a.x],
    [a.y - b.y, a.y - rect.y],
    [b.y - a.y, rect.y + rect.h - a.y],
  ] as const
  for (const [direction, distance] of sides) {
    if (direction === 0) {
      if (distance <= 0) return false
    } else if (direction < 0) from = Math.max(from, distance / direction)
    else to = Math.min(to, distance / direction)
  }
  return from < to
}

function side(a: Point, b: Point, c: Point): number {
  return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
}

/** The segments cross, each one going to the other side. Touching is not crossing. */
export function crosses(s: Segment, t: Segment): boolean {
  return (
    side(s.a, s.b, t.a) * side(s.a, s.b, t.b) < 0 && side(t.a, t.b, s.a) * side(t.a, t.b, s.b) < 0
  )
}

/** How far two parallel segments, horizontal or vertical, run beside each other within `gap`. */
export function sharedLength(s: Segment, t: Segment, gap: number): number {
  const p = boxOf(s)
  const q = boxOf(t)
  const isAcross = p.h <= TOLERANCE && q.h <= TOLERANCE && Math.abs(p.y - q.y) < gap
  const isDown = p.w <= TOLERANCE && q.w <= TOLERANCE && Math.abs(p.x - q.x) < gap
  if (isAcross) return Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)
  if (isDown) return Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)
  return 0
}
