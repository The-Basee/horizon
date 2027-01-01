import type { Diagram, ItemId, Operation, Point } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import { newGroups } from '../groups/new-groups'
import type { Picture } from './to-flow'

/**
 * Saves where the person dropped these items: they are pinned there, and a group pins all it holds. One component that
 * is dropped in another group is not: the person chose the group, and the layout finds the place in it.
 */
export function arrange(
  picture: Picture,
  dropped: ItemId[],
  pointer: Point | null = null,
): Operation[] {
  const groups = newGroups(picture, dropped, pointer)
  const moves = groups.map(
    ({ id, group }): Operation => ({ op: 'move_to_group', target: id, group }),
  )
  const isComponent = dropped.length === 1 && picture.geometry.boxes[dropped[0] ?? '']
  if (pointer && isComponent && groups[0]?.group) return moves
  // Rust removes the pin of what changes its group, so it is sent again
  const left = new Set(groups.map(({ id }) => id))
  return [...moves, ...pinsAt(picture, dropped, left)]
}

/** Pins these components where they are, or gives them back to the layout when all of them are pinned. */
export function togglePins(picture: Picture, ids: ItemId[]): Operation[] {
  const pins = pinsAt(picture, ids)
  const isPinned = componentsIn(picture.diagram, ids).every(({ pin }) => pin)
  return isPinned ? unpin(picture.diagram, ids) : pins
}

export function unpin(diagram: Diagram, ids: ItemId[]): Operation[] {
  return componentsIn(diagram, ids).flatMap(({ id, pin }) =>
    pin ? [{ op: 'unpin', target: id }] : [],
  )
}

/** The layout starts again from nothing. What is pinned stays, unless it is released too. */
export function tidyUp(diagram: Diagram, released: ItemId[] = []): Operation[] {
  return [...unpin(diagram, released), { op: 'relayout' }]
}

/** What is pinned in a group, or in the whole diagram. */
export function pinnedIn(diagram: Diagram, group: ItemId | null = null): ItemId[] {
  const components = group ? componentsIn(diagram, [group]) : (diagram.components ?? [])
  return components.flatMap(({ id, pin }) => (pin ? [id] : []))
}

/** These components, and those that these groups hold. */
function componentsIn(diagram: Diagram, ids: ItemId[]) {
  const parents = parentsOf(diagram)
  return (diagram.components ?? []).filter(({ id }) =>
    [id, ...(parents.get(id) ?? [])].some((item) => ids.includes(item)),
  )
}

function pinsAt(
  { diagram, geometry }: Picture,
  ids: ItemId[],
  again: Set<ItemId> = new Set(),
): Operation[] {
  return componentsIn(diagram, ids).flatMap(({ id, pin }): Operation[] => {
    const box = geometry.boxes[id]
    if (!box) return []
    const isThere = pin && pin.x === box.x && pin.y === box.y && !again.has(id)
    return isThere ? [] : [{ op: 'pin', target: id, position: { x: box.x, y: box.y } }]
  })
}
