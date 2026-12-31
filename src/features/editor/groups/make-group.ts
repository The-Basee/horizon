import type { Diagram, Group, ItemId, Operation } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import { movedItems } from '../panel/move-to-group'

/** The `ref` and the first name of a new group. */
export const NEW_GROUP = { ref: 'group', name: 'Group' }
export const MOST_LEVELS = 5

/** In the order of the panel. */
const COLORS: NonNullable<Group['color']>[] = [
  'slate',
  'blue',
  'green',
  'amber',
  'red',
  'violet',
  'pink',
  'teal',
]

/** One batch: a group in the closest one that holds every selected item, with these items inside. */
export function groupOperations(diagram: Diagram, selection: ItemId[]): Operation[] {
  const items = movedItems(diagram, selection)
  if (items.length === 0) return []
  const parents = parentsOf(diagram)
  const [first = [], ...others] = items.map(({ id }) => parents.get(id) ?? [])
  const group = first.find((id) => others.every((holders) => holders.includes(id))) ?? null
  const color = freeColor(diagram, group)
  return [
    { op: 'add_group', ...NEW_GROUP, group, color },
    ...items.map(
      ({ id }): Operation => ({ op: 'move_to_group', target: id, group: NEW_GROUP.ref }),
    ),
  ]
}

/** The first colour that no group beside the new one has, or else the one that the fewest have. */
function freeColor({ groups = [] }: Diagram, parent: ItemId | null) {
  const beside = groups.filter(({ group = null }) => group === parent)
  const uses = (color: Group['color']) =>
    beside.filter((other) => (other.color ?? 'slate') === color).length
  return COLORS.toSorted((a, b) => uses(a) - uses(b))[0]
}

/** Do the groups stay in the limit when these items go in a group, or in a new one there? */
export function isInLimit(
  diagram: Diagram,
  items: ItemId[],
  group: ItemId | null,
  added = 0,
): boolean {
  const parents = parentsOf(diagram)
  const inside = (diagram.groups ?? []).map(
    ({ id }) => [id, ...(parents.get(id) ?? [])].findIndex((holder) => items.includes(holder)) + 1,
  )
  const levels = Math.max(0, ...inside) + added
  const outside = group ? (parents.get(group)?.length ?? 0) + 1 : 0
  // a component adds no level: it can go in a group that is too deep in its file
  return levels === 0 || outside + levels <= MOST_LEVELS
}
