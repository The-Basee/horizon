import type { Diagram, ItemId, Point } from '@/ipc'
import type { Rect } from '@/layout'
import { parentsOf } from '@/layout/tree'
import type { Picture } from '../canvas/to-flow'
import { itemAt, rectOf } from '../draw/item-at'
import { movedItems } from '../panel/move-to-group'
import { isInLimit } from './make-group'

const middleOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })

/**
 * The moved items that change their group. With the pointer, all go to the innermost group under it, when that is not
 * the one of the item that is held, the first of `moved`. With the keys, each one goes where its middle is.
 */
export function newGroups(
  { diagram, geometry }: Picture,
  moved: ItemId[],
  pointer: Point | null,
): { id: ItemId; group: ItemId | null }[] {
  const parents = parentsOf(diagram)
  // a group does not go in itself or in what it holds
  const others = Object.fromEntries(
    Object.entries(geometry.groups).filter(
      ([id]) => ![id, ...(parents.get(id) ?? [])].some((holder) => moved.includes(holder)),
    ),
  )
  const groupAt = (at: Point) => itemAt({ boxes: {}, groups: others }, at)
  const items = movedItems(diagram, moved)
  const [held = ''] = moved
  const first = items.find(({ id }) => id === held || parents.get(held)?.includes(id))
  if (pointer && groupAt(pointer) === (first?.group ?? null)) return []

  return items.flatMap(({ id, group: own }) => {
    const rect = rectOf(geometry, id)
    const at = pointer ?? (rect && middleOf(rect))
    const group = at ? groupAt(at) : null
    if (!at || group === (own ?? null) || !canHold(diagram, group, id)) return []
    return [{ id, group }]
  })
}

/** Not when a connection would join a group and what it holds, which Rust refuses, or when it is too deep. */
function canHold(diagram: Diagram, group: ItemId | null, item: ItemId): boolean {
  if (!group) return true
  const parents = parentsOf(diagram)
  const holders = [group, ...(parents.get(group) ?? [])]
  const isMoved = (id: ItemId) => id === item || parents.get(id)?.includes(item)
  const isJoined = diagram.connections?.some(
    ({ from, to }) =>
      (holders.includes(from) && isMoved(to)) || (holders.includes(to) && isMoved(from)),
  )
  return !isJoined && isInLimit(diagram, [item], group)
}
