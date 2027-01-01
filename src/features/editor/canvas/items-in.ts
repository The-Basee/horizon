import type { ItemId, Mark } from '@/ipc'
import type { Geometry, Rect } from '@/layout'
import { markTextWidth } from '@/lib/mark-text-width'
import { boundsOf } from '@/scene/mark-bounds'

const holds = (box: Rect, { x, y, w, h }: Rect) =>
  x >= box.x && x + w <= box.x + box.w && y >= box.y && y + h <= box.y + box.h

/** What a selection box takes: each component it touches. */
export function itemsIn({ boxes }: Geometry, box: Rect): ItemId[] {
  const touches = ({ x, y, w, h }: Rect) =>
    x < box.x + box.w && x + w > box.x && y < box.y + box.h && y + h > box.y
  return Object.keys(boxes).filter((id) => {
    const rect = boxes[id]
    return rect && touches(rect)
  })
}

/** The drawings that are whole in the box: one is often around components, and would come with each of them. */
export const marksIn = (marks: Mark[], box: Rect): string[] =>
  marks.filter((mark) => holds(box, boundsOf(mark, markTextWidth))).map(({ id }) => id)
