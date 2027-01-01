import type { Diagram, ItemId, Operation } from '@/ipc'

/** Deletes what is selected. */
export function deleteOperations(
  { connections = [], components = [] }: Diagram,
  selection: ItemId[],
): Operation[] {
  const targets = (items: { id: ItemId }[]) =>
    items.map(({ id }) => id).filter((id) => selection.includes(id))
  return [
    // first: a connection leaves with its component
    ...targets(connections).map((target): Operation => ({ op: 'disconnect', target })),
    ...targets(components).map((target): Operation => ({ op: 'remove_component', target })),
  ]
}

/** Takes away what was copied: the arrows that are only selected are not. */
export const cutOperations = ({ components }: Diagram, selection: ItemId[]): Operation[] =>
  deleteOperations({ components }, selection)
