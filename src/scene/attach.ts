import type { Mark, Point } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { type Arrow, cornersOfFigure, distance, type Figure, middle, turned } from './mark-path.ts'

/** What an arrow can hold on to: a shape, a component or a group. */
export type Target = Omit<Figure, 'type'> & { id: string }
/** A place on a target, in thousandths of its size from its top left, before it is turned. */
export type Attached = NonNullable<Arrow['from']>

const targetOf = (id: string, { x, y, w, h }: Rect): Target => ({
  id,
  form: 'rectangle',
  start: { x, y },
  end: { x: x + w, y: y + h },
})

export function targetsOf(marks: Mark[], { boxes, groups }: Pick<Geometry, 'boxes' | 'groups'>) {
  return [
    ...marks.flatMap(({ id, shape }) => (shape.type === 'figure' ? [{ ...shape, id }] : [])),
    ...Object.entries(boxes).map(([id, box]) => targetOf(id, box)),
    ...Object.entries(groups).map(([id, { frame }]) => targetOf(id, frame)),
  ]
}

const frameOf = ({ start, end }: Target) => ({
  left: Math.min(start.x, end.x),
  top: Math.min(start.y, end.y),
  w: Math.abs(end.x - start.x) || 1,
  h: Math.abs(end.y - start.y) || 1,
})

/** The place on the border of a target that is the closest to a point. */
export function closestOn(target: Target, to: Point): Attached {
  const { left, top, w, h } = frameOf(target)
  const local = turned(to, middle(target.start, target.end), -(target.angle ?? 0))
  const { x, y } =
    target.form === 'ellipse'
      ? onEllipse({ x: left + w / 2, y: top + h / 2 }, w / 2, h / 2, local)
      : onCorners(cornersOfFigure({ ...target, angle: 0 }), local)
  const part = (from: number, size: number, value: number) =>
    Math.round(((value - from) / size) * 1000)
  return { id: target.id, at: { x: part(left, w, x), y: part(top, h, y) } }
}

/** Where a place of a target is now. */
export function pointOn(target: Target, at: Point): Point {
  const { left, top, w, h } = frameOf(target)
  const place = { x: left + (w * at.x) / 1000, y: top + (h * at.y) / 1000 }
  const { x, y } = turned(place, middle(target.start, target.end), target.angle ?? 0)
  return { x: Math.round(x), y: Math.round(y) }
}

/** Is a point inside a target, or at most `reach` from its border? */
export function isOn(target: Target, point: Point, reach: number): boolean {
  const { left, top, w, h } = frameOf(target)
  const { x, y } = turned(point, middle(target.start, target.end), -(target.angle ?? 0))
  return x >= left - reach && x <= left + w + reach && y >= top - reach && y <= top + h + reach
}

/** Moves one end of an arrow. The bend follows by half, so the line keeps its form. */
export function withEnd(shape: Arrow, end: 'start' | 'end', to: Point): Arrow {
  const bend = {
    x: Math.round(shape.bend.x + (to.x - shape[end].x) / 2),
    y: Math.round(shape.bend.y + (to.y - shape[end].y) / 2),
  }
  return { ...shape, [end]: { x: Math.round(to.x), y: Math.round(to.y) }, bend }
}

/** The arrows follow what they hold on to. One whose target is gone stays where it was. */
export function followTargets(marks: Mark[], targets: Target[]): Mark[] {
  const byId = new Map(targets.map((target) => [target.id, target]))
  return marks.map((mark) => {
    if (mark.shape.type !== 'arrow') return mark
    let { shape } = mark
    for (const [end, attached] of [
      ['start', shape.from],
      ['end', shape.to],
    ] as const) {
      const target = attached ? byId.get(attached.id) : undefined
      if (!attached || !target) continue
      const point = pointOn(target, attached.at)
      if (distance(point, shape[end]) > 0) shape = withEnd(shape, end, point)
    }
    return shape === mark.shape ? mark : { ...mark, shape }
  })
}

function onCorners(corners: Point[], to: Point): Point {
  const places = corners.map((a, index) => {
    const b = corners[(index + 1) % corners.length] ?? a
    const [w, h] = [b.x - a.x, b.y - a.y]
    const along = ((to.x - a.x) * w + (to.y - a.y) * h) / (w * w + h * h || 1)
    const part = Math.min(1, Math.max(0, along))
    return { x: a.x + part * w, y: a.y + part * h }
  })
  return places.reduce((best, place) => (distance(place, to) < distance(best, to) ? place : best))
}

/** Comes closer in a few steps, each one on the circle that fits the ellipse there. */
function onEllipse(center: Point, a: number, b: number, to: Point): Point {
  const [px, py] = [Math.abs(to.x - center.x), Math.abs(to.y - center.y)]
  let [tx, ty] = [Math.SQRT1_2, Math.SQRT1_2]
  for (let step = 0; step < 4; step++) {
    const ex = ((a * a - b * b) * tx ** 3) / a
    const ey = ((b * b - a * a) * ty ** 3) / b
    const radius = Math.hypot(a * tx - ex, b * ty - ey)
    const away = Math.hypot(px - ex, py - ey) || 1
    tx = Math.min(1, Math.max(0, (((px - ex) * radius) / away + ex) / a))
    ty = Math.min(1, Math.max(0, (((py - ey) * radius) / away + ey) / b))
    const length = Math.hypot(tx, ty) || 1
    tx /= length
    ty /= length
  }
  return {
    x: center.x + a * tx * (to.x < center.x ? -1 : 1),
    y: center.y + b * ty * (to.y < center.y ? -1 : 1),
  }
}
