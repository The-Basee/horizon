import type { Diagram, Mark } from '@/ipc'
import type { Geometry } from '@/layout'
import { followTargets, targetsOf } from '@/scene/attach'
import { boundsOf, union } from '@/scene/mark-bounds'
import { markTextWidth } from './mark-text-width'

/** A diagram with what the person drew over it, and the space that both take. */
export function drawnPicture(
  { diagram, geometry }: { diagram: Diagram; geometry: Geometry },
  drawing: Mark[],
) {
  const marks = followTargets(drawing, targetsOf(drawing, geometry))
  const { bounds } = geometry
  const drawn = marks.map((mark) => boundsOf(mark, markTextWidth))
  // an empty diagram has no size
  const whole = union(bounds.w > 0 ? [bounds, ...drawn] : drawn) ?? bounds
  return { diagram, marks, geometry: { ...geometry, bounds: whole } }
}
