import type { Diagram, Mark } from '@/ipc'
import type { Geometry } from '@/layout'
import { wrap } from '@/layout/wrap'
import { followTargets, targetsOf } from '@/scene/attach'
import { boundsOf, union } from '@/scene/mark-bounds'
import { type Heading, subtitleStyle, titleStyle } from '@/scene/title'
import { markTextWidth, textWidth } from './mark-text-width'

/** A diagram with what the person drew over it, the space that both take, and the title that fits over it. */
export function drawnPicture(
  { diagram, geometry }: { diagram: Diagram; geometry: Geometry },
  drawing: Mark[],
) {
  const marks = followTargets(drawing, targetsOf(drawing, geometry))
  const { bounds } = geometry
  const drawn = marks.map((mark) => boundsOf(mark, markTextWidth))
  // an empty diagram has no size
  const whole = union(bounds.w > 0 ? [bounds, ...drawn] : drawn) ?? bounds
  // a title that is wider than the diagram takes two lines, then is cut
  const linesOf = (text: string | null | undefined, style: typeof titleStyle) =>
    wrap(text ?? '', { width: whole.w, maxLines: 2, measure: (line) => textWidth(line, style) })
      .lines
  const heading: Heading = {
    title: linesOf(diagram.title, titleStyle),
    subtitle: linesOf(diagram.subtitle, subtitleStyle),
  }
  return { diagram, marks, heading, geometry: { ...geometry, bounds: whole } }
}
