import type { Mark, Point } from '@/ipc'
import { withEnd } from '@/scene/attach'
import { type Arrow, distance, type Figure, middle, turned } from '@/scene/mark-path'
import type { ArrowLine } from './tool-store'

export type { Figure }
export type Handle = 'start' | 'bend' | 'end' | 'left' | 'right'

/** How far a new curve goes from the straight line, for a length of 1. */
const CURVE = 0.2

/** Rust keeps whole pixels. */
export function round({ x, y }: Point): Point {
  return { x: Math.round(x), y: Math.round(y) }
}

export function newMark(shape: Mark['shape'], color: Mark['color']): Mark {
  return { id: crypto.randomUUID(), color, shape }
}

export function arrow(line: ArrowLine, start: Point, end: Point, head = true): Arrow {
  const { x, y } = middle(start, end)
  const bend =
    line === 'curved'
      ? { x: x + (end.y - start.y) * CURVE, y: y - (end.x - start.x) * CURVE }
      : { x, y }
  return { type: 'arrow', line, start: round(start), bend: round(bend), end: round(end), head }
}

/** With equal sides, a square or a circle. */
export function figure(form: Figure['form'], start: Point, to: Point, isEqual: boolean): Figure {
  const size = Math.max(Math.abs(to.x - start.x), Math.abs(to.y - start.y))
  const side = (from: number, end: number) => from + (end < from ? -size : size)
  const end = isEqual ? { x: side(start.x, to.x), y: side(start.y, to.y) } : to
  return { type: 'figure', form, start: round(start), end: round(end) }
}

/** The angle of a shape whose top looks at a point. In steps of 15 degrees when asked. */
export function facing(center: Point, to: Point, isStepped: boolean): number {
  const degrees = (Math.atan2(to.x - center.x, center.y - to.y) * 180) / Math.PI
  const step = isStepped ? 15 : 1
  return (Math.round(degrees / step) * step + 360) % 360
}

/** Moves one corner of a figure: the opposite one stays where it is drawn. */
function withCorner(shape: Figure, handle: Handle, to: Point): Figure {
  const { start, end, angle = 0 } = shape
  const opposite = {
    start: end,
    end: start,
    left: { x: end.x, y: start.y },
    right: { x: start.x, y: end.y },
    bend: start,
  }[handle]
  const fixed = turned(opposite, middle(start, end), angle)
  const center = middle(fixed, to)
  const [a, b] = [turned(to, center, -angle), turned(fixed, center, -angle)]
  const corners = {
    start: [a, b],
    end: [b, a],
    left: [
      { x: a.x, y: b.y },
      { x: b.x, y: a.y },
    ],
    right: [
      { x: b.x, y: a.y },
      { x: a.x, y: b.y },
    ],
    bend: [start, end],
  }[handle]
  return { ...shape, start: round(corners[0] ?? start), end: round(corners[1] ?? end) }
}

/** Moves one point of a mark. An end of an arrow leaves what it held on to. */
export function withHandle(shape: Mark['shape'], handle: Handle, to: Point): Mark['shape'] {
  if (shape.type === 'figure') return withCorner(shape, handle, to)
  if (shape.type !== 'arrow' || handle === 'left' || handle === 'right') return shape
  if (handle === 'bend') {
    // a straight line that is pulled is a curve
    const line = shape.line === 'straight' ? 'curved' : shape.line
    return { ...shape, line, bend: round(to) }
  }
  return { ...withEnd(shape, handle, to), [handle === 'start' ? 'from' : 'to']: null }
}

export function moved(mark: Mark, by: Point): Mark {
  const move = ({ x, y }: Point) => round({ x: x + by.x, y: y + by.y })
  const { shape } = mark
  switch (shape.type) {
    case 'pencil':
      return { ...mark, shape: { ...shape, points: shape.points.map(move) } }
    case 'text':
      return { ...mark, shape: { ...shape, at: move(shape.at) } }
    case 'figure':
      return { ...mark, shape: { ...shape, start: move(shape.start), end: move(shape.end) } }
    case 'arrow': {
      const { start, bend, end } = shape
      const free = { from: null, to: null }
      return {
        ...mark,
        shape: { ...shape, ...free, start: move(start), bend: move(bend), end: move(end) },
      }
    }
    default:
      return shape satisfies never
  }
}

/** Moved together with other things: an arrow still holds on to what it held on to. */
export function carried(mark: Mark, by: Point): Mark {
  const next = moved(mark, by)
  if (mark.shape.type !== 'arrow' || next.shape.type !== 'arrow') return next
  return { ...next, shape: { ...next.shape, from: mark.shape.from, to: mark.shape.to } }
}

/** Another form for an arrow that is there: its ends stay. */
export function withLine(mark: Mark, line: ArrowLine): Mark {
  const { shape } = mark
  return shape.type === 'arrow'
    ? { ...mark, shape: { ...shape, ...arrow(line, shape.start, shape.end, shape.head) } }
    : mark
}

/** In the place of the one with its id, or over the others. */
export function put(marks: Mark[], mark: Mark): Mark[] {
  return marks.some(({ id }) => id === mark.id)
    ? marks.map((other) => (other.id === mark.id ? mark : other))
    : [...marks, mark]
}

/** A click, and not a drawing. */
export function isTooShort(shape: Arrow | Figure, zoom: number): boolean {
  return distance(shape.start, shape.end) * zoom < 8
}
