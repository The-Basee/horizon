import type { ItemId, Mark } from '@/ipc'
import type { Rect } from '@/layout'
import { parentsOf } from '@/layout/tree'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'
import type { Picture } from './to-flow'

const holds = (box: Rect, { x, y, w, h }: Rect) =>
  x >= box.x && x + w <= box.x + box.w && y >= box.y && y + h <= box.y + box.h

/** What a selection box takes: each component it touches, and a group only when it holds all of it. Such a group stands for what is in it. */
export function itemsIn({ diagram, geometry }: Picture, box: Rect): ItemId[] {
  const touches = ({ x, y, w, h }: Rect) =>
    x < box.x + box.w && x + w > box.x && y < box.y + box.h && y + h > box.y
  const groups = Object.keys(geometry.groups).filter((id) => {
    const frame = geometry.groups[id]?.frame
    return frame && holds(box, frame)
  })
  const components = Object.keys(geometry.boxes).filter((id) => {
    const rect = geometry.boxes[id]
    return rect && touches(rect)
  })
  const parents = parentsOf(diagram)
  return [...groups, ...components].filter(
    (id) => !parents.get(id)?.some((group) => groups.includes(group)),
  )
}

/** The drawings that are whole in the box: one is often around components, and would come with each of them. */
export const marksIn = (marks: Mark[], box: Rect): string[] =>
  marks.filter((mark) => holds(box, boundsOf(mark, markTextWidth))).map(({ id }) => id)
