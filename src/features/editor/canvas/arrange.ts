import type { Diagram, ItemId, Operation } from '@/ipc'
import type { Picture } from './to-flow'

/** Saves where the person dropped these components: they are pinned there. */
export function arrange({ diagram, geometry }: Picture, dropped: ItemId[]): Operation[] {
  return componentsIn(diagram, dropped).flatMap(({ id, pin }): Operation[] => {
    const box = geometry.boxes[id]
    if (!box || (pin && pin.x === box.x && pin.y === box.y)) return []
    return [{ op: 'pin', target: id, position: { x: box.x, y: box.y } }]
  })
}

/** Pins these components where they are, or gives them back to the layout when all of them are pinned. */
export function togglePins(picture: Picture, ids: ItemId[]): Operation[] {
  const pins = arrange(picture, ids)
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

/** What is pinned in the diagram. */
export function pinnedIn({ components = [] }: Diagram): ItemId[] {
  return components.flatMap(({ id, pin }) => (pin ? [id] : []))
}

function componentsIn({ components = [] }: Diagram, ids: ItemId[]) {
  return components.filter(({ id }) => ids.includes(id))
}
