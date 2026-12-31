import type { Mark, Point } from '@/ipc'
import type { Rect } from '@/layout'
import { bendOf, cornersOfFigure } from './mark-path.ts'
import { MARK_TEXT } from './mark-shape.tsx'

/** Half a line, and the side of an arrow head. */
const AROUND = 6

/** What holds a mark. `measure` gives the width of a text in the style of `MARK_TEXT`. */
export function boundsOf({ shape }: Mark, measure: (text: string) => number): Rect {
  if (shape.type === 'text') {
    const lines = shape.text.split('\n')
    return {
      ...shape.at,
      w: Math.ceil(Math.max(...lines.map(measure))),
      h: lines.length * MARK_TEXT.line,
    }
  }
  const points: Point[] =
    shape.type === 'pencil'
      ? shape.points
      : shape.type === 'figure'
        ? cornersOfFigure(shape)
        : [shape.start, bendOf(shape), shape.end]
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const x = xs.reduce((a, b) => Math.min(a, b)) - AROUND
  const y = ys.reduce((a, b) => Math.min(a, b)) - AROUND
  const right = xs.reduce((a, b) => Math.max(a, b)) + AROUND
  const bottom = ys.reduce((a, b) => Math.max(a, b)) + AROUND
  return { x, y, w: right - x, h: bottom - y }
}

/** What holds all of them. */
export function union(rects: Rect[]): Rect | null {
  return rects.reduce<Rect | null>((all, rect) => {
    if (!all) return rect
    const x = Math.min(all.x, rect.x)
    const y = Math.min(all.y, rect.y)
    const right = Math.max(all.x + all.w, rect.x + rect.w)
    const bottom = Math.max(all.y + all.h, rect.y + rect.h)
    return { x, y, w: right - x, h: bottom - y }
  }, null)
}
