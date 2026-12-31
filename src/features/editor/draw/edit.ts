import type { Mark, Point } from '@/ipc'
import { distance, middle } from '@/scene/mark-path'
import type { ArrowLine } from './tool-store'

export type Arrow = Extract<Mark['shape'], { type: 'arrow' }>
export type Handle = 'start' | 'bend' | 'end'

/** How far a new curve goes from the straight line, for a length of 1. */
const CURVE = 0.2

/** Rust keeps whole pixels. */
export function round({ x, y }: Point): Point {
  return { x: Math.round(x), y: Math.round(y) }
}

export function newMark(shape: Mark['shape'], color: Mark['color']): Mark {
  return { id: crypto.randomUUID(), color, shape }
}

export function arrow(line: ArrowLine, start: Point, end: Point): Arrow {
  const { x, y } = middle(start, end)
  const bend =
    line === 'curved'
      ? { x: x + (end.y - start.y) * CURVE, y: y - (end.x - start.x) * CURVE }
      : { x, y }
  return { type: 'arrow', line, start: round(start), bend: round(bend), end: round(end) }
}

/** Moves one point of an arrow. The bend follows an end by half, so the line keeps its form. */
export function withHandle(shape: Arrow, handle: Handle, to: Point): Arrow {
  if (handle === 'bend') {
    // a straight line that is pulled is a curve
    const line = shape.line === 'straight' ? 'curved' : shape.line
    return { ...shape, line, bend: round(to) }
  }
  const by = { x: (to.x - shape[handle].x) / 2, y: (to.y - shape[handle].y) / 2 }
  const bend = { x: shape.bend.x + by.x, y: shape.bend.y + by.y }
  return { ...shape, [handle]: round(to), bend: round(bend) }
}

export function moved(mark: Mark, by: Point): Mark {
  const move = ({ x, y }: Point) => round({ x: x + by.x, y: y + by.y })
  const { shape } = mark
  switch (shape.type) {
    case 'pencil':
      return { ...mark, shape: { ...shape, points: shape.points.map(move) } }
    case 'text':
      return { ...mark, shape: { ...shape, at: move(shape.at) } }
    case 'arrow': {
      const { start, bend, end } = shape
      return { ...mark, shape: { ...shape, start: move(start), bend: move(bend), end: move(end) } }
    }
    default:
      return shape satisfies never
  }
}

/** Another form for an arrow that is there: its ends stay. */
export function withLine(mark: Mark, line: ArrowLine): Mark {
  const { shape } = mark
  return shape.type === 'arrow' ? { ...mark, shape: arrow(line, shape.start, shape.end) } : mark
}

/** In the place of the one with its id, or over the others. */
export function put(marks: Mark[], mark: Mark): Mark[] {
  return marks.some(({ id }) => id === mark.id)
    ? marks.map((other) => (other.id === mark.id ? mark : other))
    : [...marks, mark]
}

export function isTooShort(shape: Arrow, zoom: number): boolean {
  return distance(shape.start, shape.end) * zoom < 8
}
