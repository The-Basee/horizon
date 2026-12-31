import type { Diagram, ItemId, Operation } from '@/ipc'
import type { Geometry } from '@/layout'
import { parentsOf } from '@/layout/tree'
import { itemAt } from '../draw/item-at'
import type { Picture } from './to-flow'

/**
 * Saves the places that are on the screen. All of them: from the first move, the board is arranged by the person
 * and nothing moves by itself. A component dropped in another group, or out of its own, changes its group.
 */
export function arrange({ diagram, geometry }: Picture, dropped: ItemId[]): Operation[] {
  return (diagram.components ?? []).flatMap(({ id, group = null, pin }): Operation[] => {
    const box = geometry.boxes[id]
    if (!box) return []
    const next = dropped.includes(id) ? groupUnder(diagram, geometry, id) : group
    const isThere = pin && pin.x === box.x && pin.y === box.y
    return [
      ...(next === group ? [] : [{ op: 'move_to_group' as const, target: id, group: next }]),
      ...(isThere ? [] : [{ op: 'pin' as const, target: id, position: { x: box.x, y: box.y } }]),
    ]
  })
}

/** The group where the middle of a component is. Its own one when it is linked to the other: Rust refuses that. */
function groupUnder(diagram: Diagram, { boxes, groups }: Geometry, id: ItemId): ItemId | null {
  const own = diagram.components?.find((component) => component.id === id)?.group ?? null
  const { [id]: box } = boxes
  if (!box) return own
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  const next = itemAt({ boxes: {}, groups }, middle)
  if (!next) return null
  const outer = [next, ...(parentsOf(diagram).get(next) ?? [])]
  const isLinked = diagram.connections?.some(
    ({ from, to }) => (from === id && outer.includes(to)) || (to === id && outer.includes(from)),
  )
  return isLinked ? own : next
}

/** Gives every place back to the layout, which starts again from nothing. */
export function tidyUp(diagram: Diagram): Operation[] {
  const pinned = (diagram.components ?? []).filter(({ pin }) => pin)
  return [...pinned.map(({ id }): Operation => ({ op: 'unpin', target: id })), { op: 'relayout' }]
}
