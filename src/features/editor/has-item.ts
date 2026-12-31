import type { Diagram, ItemId } from '@/ipc'

export function hasItem(diagram: Diagram | null, id: ItemId): boolean {
  const { components = [], groups = [], connections = [] } = diagram ?? {}
  return [components, groups, connections].some((items) => items.some((item) => item.id === id))
}
