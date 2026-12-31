import type { Mark, Point } from '@/ipc'

type Arrow = Extract<Mark['shape'], { type: 'arrow' }>
type Figure = Extract<Mark['shape'], { type: 'figure' }>
type Drawn = Exclude<Mark['shape'], { type: 'text' }>

const HEAD = { length: 14, halfWidth: 6 }
const RADIUS = 12

/** Everything that is drawn as one line. */
export function markPath(shape: Drawn): string {
  if (shape.type === 'pencil') return pencilPath(shape.points)
  if (shape.type === 'figure') return figurePath(shape)
  const { line, head } = markArrowPath(shape)
  return shape.head === false ? line : line + head
}

export function figurePath({ form, start, end }: Figure): string {
  const [left, right] = [Math.min(start.x, end.x), Math.max(start.x, end.x)]
  const [top, bottom] = [Math.min(start.y, end.y), Math.max(start.y, end.y)]
  const { x, y } = middle(start, end)
  if (form === 'ellipse') {
    const radii = `${(right - left) / 2} ${(bottom - top) / 2}`
    return `M${at({ x: left, y })}A${radii} 0 1 1 ${at({ x: right, y })}A${radii} 0 1 1 ${at({ x: left, y })}Z`
  }
  const corners =
    form === 'diamond'
      ? [
          { x, y: top },
          { x: right, y },
          { x, y: bottom },
          { x: left, y },
        ]
      : [
          { x: left, y: top },
          { x: right, y: top },
          { x: right, y: bottom },
          { x: left, y: bottom },
        ]
  const turns = corners.map((corner, index) =>
    rounded(corners.at(index - 1) ?? corner, corner, corners[(index + 1) % 4] ?? corner),
  )
  return `M${turns.join('').slice(1)}Z`
}

/** A smooth line through the way of the pointer: each point pulls the line, which goes through the middles. */
export function pencilPath(points: Point[]): string {
  const [first, ...rest] = points
  const last = rest.at(-1)
  if (!first) return ''
  // a click is a dot
  if (!last) return `M${at(first)}h0.01`
  const middles = rest.slice(0, -1).map((point, index) => {
    const next = rest[index + 1] ?? last
    return `Q${at(point)} ${at(middle(point, next))}`
  })
  return `M${at(first)}${middles.join('')}L${at(last)}`
}

/** The line of an arrow and its head. */
export function markArrowPath({ line, start, bend, end }: Arrow): { line: string; head: string } {
  // the middle of a curve is `bend`, so its control point is twice as far
  const ends = middle(start, end)
  const pull = { x: 2 * bend.x - ends.x, y: 2 * bend.y - ends.y }
  const corners = line === 'elbow' ? cornersOf({ start, bend, end }) : []
  const from = line === 'curved' ? pull : (corners.at(-1) ?? start)
  return {
    line:
      line === 'curved'
        ? `M${at(start)}Q${at(pull)} ${at(end)}`
        : `M${at(start)}${corners.map((corner, index) => rounded(corners[index - 1] ?? start, corner, corners[index + 1] ?? end)).join('')}L${at(end)}`,
    head: headPath(distance(from, end) < 1 ? start : from, end),
  }
}

/** Leaves along the longer side, and turns twice where `bend` is. */
export function cornersOf({ start, bend, end }: Pick<Arrow, 'start' | 'bend' | 'end'>): Point[] {
  const isWide = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
  const corners = isWide
    ? [
        { x: bend.x, y: start.y },
        { x: bend.x, y: end.y },
      ]
    : [
        { x: start.x, y: bend.y },
        { x: end.x, y: bend.y },
      ]
  const points = [start, ...corners, end]
  // two points at one place have no direction
  return corners.filter(
    (corner, index) => distance(points[index] ?? start, corner) >= 1 && distance(corner, end) >= 1,
  )
}

/** Where the handle that bends an arrow is. */
export function bendOf({ line, start, bend, end }: Arrow): Point {
  if (line === 'curved') return bend
  if (line === 'straight') return middle(start, end)
  const isWide = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
  const between = middle(start, end)
  return isWide ? { x: bend.x, y: between.y } : { x: between.x, y: bend.y }
}

export function middle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function headPath(from: Point, to: Point): string {
  const length = distance(from, to)
  if (length === 0) return ''
  const x = (to.x - from.x) / length
  const y = (to.y - from.y) / length
  const side = (aside: number) =>
    at({ x: to.x - x * HEAD.length - y * aside, y: to.y - y * HEAD.length + x * aside })
  return `M${side(HEAD.halfWidth)}L${at(to)}L${side(-HEAD.halfWidth)}`
}

function rounded(before: Point, corner: Point, after: Point): string {
  const room = Math.min(RADIUS, distance(before, corner) / 2, distance(corner, after) / 2)
  const towards = (to: Point) => {
    const part = room / (distance(corner, to) || 1)
    return { x: corner.x + (to.x - corner.x) * part, y: corner.y + (to.y - corner.y) * part }
  }
  return `L${at(towards(before))}Q${at(corner)} ${at(towards(after))}`
}

function at({ x, y }: Point): string {
  return `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`
}
