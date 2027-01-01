import type { ItemId, Point } from '@/ipc'
import type { Geometry, Rect } from '@/layout'

const holds = ({ x, y, w, h }: Rect, at: Point) =>
  at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h

/** Where a component is drawn. */
export const rectOf = ({ boxes }: Geometry, id: ItemId): Rect | undefined => boxes[id]

/** The component under a point, the smallest one first. */
export const itemAt = ({ boxes }: Pick<Geometry, 'boxes'>, at: Point): ItemId | null =>
  Object.entries(boxes)
    .filter(([, rect]) => holds(rect, at))
    .sort(([, a], [, b]) => a.w * a.h - b.w * b.h)[0]?.[0] ?? null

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
