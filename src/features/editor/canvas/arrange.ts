import type { Diagram, ItemId, Operation, Point } from '@/ipc'
import { newGroups } from '../groups/new-groups'
import type { Picture } from './to-flow'

/**
 * Saves the places that are on the screen. All of them: from the first move, the board is arranged by the person
 * and nothing moves by itself. What is dropped in another group, or out of its own, changes its group.
 */
export function arrange(
  picture: Picture,
  dropped: ItemId[],
  pointer: Point | null = null,
): Operation[] {
  const { diagram, geometry } = picture
  const moves = newGroups(picture, dropped, pointer).map(
    ({ id, group }): Operation => ({ op: 'move_to_group', target: id, group }),
  )
  const pins = (diagram.components ?? []).flatMap(({ id, pin }): Operation[] => {
    const box = geometry.boxes[id]
    if (!box) return []
    const isThere = pin && pin.x === box.x && pin.y === box.y
    return isThere ? [] : [{ op: 'pin', target: id, position: { x: box.x, y: box.y } }]
  })
  return [...moves, ...pins]
}

/** Gives every place back to the layout, which starts again from nothing. */
export function tidyUp(diagram: Diagram): Operation[] {
  const pinned = (diagram.components ?? []).filter(({ pin }) => pin)
  return [...pinned.map(({ id }): Operation => ({ op: 'unpin', target: id })), { op: 'relayout' }]
}
