import type { Point } from '@/ipc'
import { type Attached, closestOn, isOn, pointOn, type Target } from '@/scene/attach'
import { distance } from '@/scene/mark-path'

/** Outside a target, on the screen. */
const NEAR = 12
/** Inside one. Deeper in a large shape or a group, an arrow starts where it is drawn. */
const DEEP = 60

export type Hit = { target: Target; attached: Attached; point: Point }

/** What an arrow holds on to at a point: the smallest one, as a shape can go around others. */
export function targetAt(targets: Target[], at: Point, zoom: number, not?: string): Hit | null {
  const hits = targets
    .filter((target) => target.id !== not && isOn(target, at, NEAR / zoom))
    .map((target) => {
      const attached = closestOn(target, at)
      return { target, attached, point: pointOn(target, attached.at) }
    })
    .filter(
      ({ target, point }) => distance(point, at) <= (isOn(target, at, 0) ? DEEP : NEAR / zoom),
    )
  const area = ({ target: { start, end } }: Hit) =>
    Math.abs(end.x - start.x) * Math.abs(end.y - start.y)
  return hits.sort((a, b) => area(a) - area(b))[0] ?? null
}
