import type { Diagram, Direction, ItemId } from '@/ipc'

/** The groups that hold each component and group, the closest first. */
export function parentsOf(diagram: Diagram): Map<ItemId, ItemId[]> {
  const items = [...(diagram.groups ?? []), ...(diagram.components ?? [])]
  const parent = new Map(items.map((item) => [item.id, item.group ?? undefined]))
  return new Map(
    items.map((item) => {
      const chain: ItemId[] = []
      let group = parent.get(item.id)
      // the core refuses a cycle: the second test only keeps a wrong file from blocking the worker
      while (group && !chain.includes(group)) {
        chain.push(group)
        group = parent.get(group)
      }
      return [item.id, chain]
    }),
  )
}

/** The direction of what a group holds. A group without its own has the one of the diagram, also in another group. */
export function directionIn({ groups, direction }: Diagram, holder?: ItemId): Direction {
  return groups?.find(({ id }) => id === holder)?.direction ?? direction ?? 'LR'
}
