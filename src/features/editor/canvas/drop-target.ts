import type { Diagram, ImportedAsset, ItemId, Operation } from '@/ipc'
import type { Geometry } from '@/layout'

/** Over this, images are only added to the project. */
export const MOST_COMPONENTS = 20

/** What gets the images: a new icon for one item, or new components. */
export type DropTarget =
  | { kind: 'icon'; op: 'update_component' | 'update_group'; id: ItemId }
  | { kind: 'components'; group: ItemId | null }

/** The target of a point of the screen. A group takes an icon on its title, and components under it. */
export function targetAt(
  element: Element | null,
  y: number,
  geometry: Geometry | null,
): DropTarget {
  const node = element?.closest<HTMLElement>('.react-flow__node')
  const id = node?.dataset.id
  if (!node || !id || !geometry) return { kind: 'components', group: null }
  const place = geometry.groups[id]
  if (!place) return { kind: 'icon', op: 'update_component', id }
  const { frame, title } = place
  const { top, height } = node.getBoundingClientRect()
  const isOnTitle = ((y - top) / height) * frame.h <= title.y + title.h - frame.y
  return isOnTitle ? { kind: 'icon', op: 'update_group', id } : { kind: 'components', group: id }
}

/** What a drop here does, for the person who still holds the files. */
export function hintOf(target: DropTarget, { components = [], groups = [] }: Diagram): string {
  const id = target.kind === 'icon' ? target.id : target.group
  const name = [...components, ...groups].find((item) => item.id === id)?.name
  if (target.kind === 'icon') return `Drop to change the icon of ${name}`
  return name ? `Drop to add to ${name}` : 'Drop to add to the diagram'
}

/** The batch for images that are in the project now. One undo takes it back, and the images stay. */
export function operationsFor(target: DropTarget, images: ImportedAsset[]): Operation[] {
  const [first] = images
  if (!first) return []
  if (target.kind === 'icon') {
    return [{ op: target.op, target: target.id, patch: { icon: first.key } }]
  }
  if (images.length > MOST_COMPONENTS) return []
  return images.map(({ key, name }, index) => ({
    op: 'add_component',
    ref: `image-${index}`,
    name,
    icon: key,
    group: target.group,
  }))
}
