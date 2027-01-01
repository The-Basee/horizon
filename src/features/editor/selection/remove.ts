import type { Diagram, ItemId, Operation } from '@/ipc'
import { movedItems } from '../panel/move-to-group'

/** Deletes what is selected. A group leaves what it holds, unless that is selected too. */
export function deleteOperations(diagram: Diagram, selection: ItemId[]): Operation[] {
  const targets = (items: { id: ItemId }[] = []) =>
    items.map(({ id }) => id).filter((id) => selection.includes(id))
  return [
    // first: a connection leaves with its component
    ...targets(diagram.connections).map((target): Operation => ({ op: 'disconnect', target })),
    ...targets(diagram.components).map((target): Operation => ({ op: 'remove_component', target })),
    ...targets(diagram.groups).map((target): Operation => ({ op: 'remove_group', target })),
  ]
}

/** Takes away what was copied: a group with all it holds. */
export function cutOperations(diagram: Diagram, selection: ItemId[]): Operation[] {
  const isGroup = (id: ItemId) => diagram.groups?.some((group) => group.id === id)
  return movedItems(diagram, selection).map(
    ({ id }): Operation =>
      isGroup(id)
        ? { op: 'remove_group', target: id, content: 'with_content' }
        : { op: 'remove_component', target: id },
  )
}
