import type { Diagram, ItemId, Point } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { parentsOf } from '@/layout/tree'

const holds = ({ x, y, w, h }: Rect, at: Point) =>
  at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h

/** Where a component or a group is drawn. */
export function rectOf({ boxes, groups }: Geometry, id: ItemId): Rect | undefined {
  return boxes[id] ?? groups[id]?.frame
}

/** The component under a point, or else the innermost group. */
export function itemAt(
  { boxes, groups }: Pick<Geometry, 'boxes' | 'groups'>,
  at: Point,
): ItemId | null {
  const under = (rects: [ItemId, Rect][]) =>
    rects
      .filter(([, rect]) => holds(rect, at))
      .sort(([, a], [, b]) => a.w * a.h - b.w * b.h)[0]?.[0]
  return (
    under(Object.entries(boxes)) ??
    under(Object.entries(groups).map(([id, { frame }]) => [id, frame])) ??
    null
  )
}

/** The connection whose label or line is at most `reach` from a point. */
export function connectionAt({ routes }: Geometry, at: Point, reach: number): ItemId | null {
  const isNear = (a: Point, b: Point) => {
    const [w, h] = [b.x - a.x, b.y - a.y]
    const along = ((at.x - a.x) * w + (at.y - a.y) * h) / (w * w + h * h || 1)
    const place = Math.min(1, Math.max(0, along))
    return Math.hypot(a.x + place * w - at.x, a.y + place * h - at.y) <= reach
  }
  const found = Object.entries(routes).find(
    ([, { points, label }]) =>
      (label && holds(label.rect, at)) ||
      points.some((point, index) => {
        const next = points[index + 1]
        return next !== undefined && isNear(point, next)
      }),
  )
  return found?.[0] ?? null
}

/** An arrow links two items, or a component with itself, but never a group with itself or what it holds: Rust refuses that. */
export function canLink(diagram: Diagram, from: ItemId | null, to: ItemId | null): boolean {
  if (!from || !to) return false
  if (from === to) return !diagram.groups?.some(({ id }) => id === from)
  const parents = parentsOf(diagram)
  return !parents.get(from)?.includes(to) && !parents.get(to)?.includes(from)
}
