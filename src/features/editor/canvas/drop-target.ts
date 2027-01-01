import type { Diagram, ImportedAsset, ItemId, Operation } from '@/ipc'

/** Over this, images are only added to the project. */
export const MOST_COMPONENTS = 20

/** What gets the images: a new icon for one component, or new components. */
export type DropTarget = { kind: 'icon'; id: ItemId } | { kind: 'components' }

/** The target of a point of the screen. */
export function targetAt(element: Element | null): DropTarget {
  const id = element?.closest<HTMLElement>('.react-flow__node')?.dataset.id
  return id ? { kind: 'icon', id } : { kind: 'components' }
}

/** What a drop here does, for the person who still holds the files. */
export function hintOf(target: DropTarget, { components = [] }: Diagram): string {
  if (target.kind === 'components') return 'Drop to add to the diagram'
  return `Drop to change the icon of ${components.find(({ id }) => id === target.id)?.name}`
}

/** The batch for images that are in the project now. One undo takes it back, and the images stay. */
export function operationsFor(target: DropTarget, images: ImportedAsset[]): Operation[] {
  const [first] = images
  if (!first) return []
  if (target.kind === 'icon') {
    return [{ op: 'update_component', target: target.id, patch: { icon: first.key } }]
  }
  if (images.length > MOST_COMPONENTS) return []
  return images.map(({ key, name }, index) => ({
    op: 'add_component',
    ref: `image-${index}`,
    name,
    icon: key,
  }))
}
