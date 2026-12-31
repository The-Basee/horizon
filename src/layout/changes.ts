import type { Diagram, ItemId } from '@/ipc'
import type { Sizes } from './measure.ts'
import { parentsOf } from './tree.ts'
import type { Geometry, Rect } from './types.ts'

/** A diagram and the places it was drawn with. */
export type Placed = { diagram: Diagram; geometry: Geometry }

/** What is different in a diagram, by what it asks from the layout. */
export type Change = {
  added: ItemId[]
  removed: ItemId[]
  resized: ItemId[]
  regrouped: ItemId[]
  /** Pinned at another place than the one it has. */
  moved: ItemId[]
  /** The connections to draw again: new ones, and those with other ends or another label. */
  edges: ItemId[]
  /** The direction of the diagram, or of a group. */
  isTurned: boolean
}

/** Less than this is not seen as a movement, in pixels. */
const STILL = 8

/** `sizes` has the texts of both diagrams measured the same way. */
export function diff(
  { diagram: before, geometry }: Placed,
  next: Diagram,
  sizes: { before: Sizes; next: Sizes },
): Change {
  const parents = { before: parentsOf(before), next: parentsOf(next) }
  const ids = [...parents.next.keys()]
  const kept = ids.filter((id) => parents.before.has(id) && isPlaced(geometry, id))
  const sizeOf = ({ boxes, titles }: Sizes, id: ItemId) => boxes.get(id) ?? titles.get(id)
  const directions = ({ direction, groups = [] }: Diagram) =>
    new Map([
      ['', direction ?? 'LR'],
      ...groups.map(({ id, direction }) => [id, direction ?? null] as const),
    ])
  const turned = { before: directions(before), next: directions(next) }
  const old = new Map(before.connections?.map((connection) => [connection.id, connection]))

  return {
    added: ids.filter((id) => !kept.includes(id)),
    removed: [...parents.before.keys()].filter((id) => !parents.next.has(id)),
    resized: kept.filter((id) => {
      const [a, b] = [sizeOf(sizes.before, id), sizeOf(sizes.next, id)]
      return a?.w !== b?.w || a?.h !== b?.h
    }),
    regrouped: kept.filter((id) => parents.before.get(id)?.[0] !== parents.next.get(id)?.[0]),
    moved: (next.components ?? []).flatMap(({ id, pin }) => {
      const box = geometry.boxes[id]
      return pin && box && (pin.x !== box.x || pin.y !== box.y) ? [id] : []
    }),
    edges: (next.connections ?? []).flatMap(({ id, from, to, label }) => {
      const same = old.get(id)
      const isSame = same?.from === from && same.to === to && (same.label ?? '') === (label ?? '')
      return isSame && geometry.routes[id] ? [] : [id]
    }),
    isTurned: [...turned.next].some(
      ([id, direction]) => turned.before.has(id) && turned.before.get(id) !== direction,
    ),
  }
}

function isPlaced({ boxes, groups }: Geometry, id: ItemId): boolean {
  return Boolean(boxes[id] ?? groups[id])
}

type Boxes = Pick<Geometry, 'boxes'>

/** The components that are in both, and more than `still` pixels away. */
export function movedItems(before: Boxes, after: Boxes, still = STILL): ItemId[] {
  const isFar = (a: Rect, b: Rect) => Math.hypot(a.x - b.x, a.y - b.y) > still
  return Object.entries(after.boxes).flatMap(([id, box]) => {
    const old = before.boxes[id]
    return old && isFar(old, box) ? [id] : []
  })
}
