import type { Diagram, ItemId, Operation } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import { isInLimit } from '../groups/make-group'

/** The choice that is not a group. */
export const NO_GROUP = 'none'

/** What moves with this selection: a member of a selected group goes with its group. */
export function movedItems(diagram: Diagram, selection: ItemId[]) {
  const parents = parentsOf(diagram)
  return [...(diagram.groups ?? []), ...(diagram.components ?? [])].filter(
    ({ id }) =>
      selection.includes(id) && !parents.get(id)?.some((group) => selection.includes(group)),
  )
}

/** The group they are all in, `NO_GROUP` at the top level, and `null` when it is not the same for all. */
export function groupOf(diagram: Diagram, selection: ItemId[]): string | null {
  const [first, ...others] = movedItems(diagram, selection).map(({ group }) => group ?? NO_GROUP)
  return first !== undefined && others.every((group) => group === first) ? first : null
}

/** Where they can go, a nested group after the ones that hold it. A group never goes inside itself. */
export function groupChoices(diagram: Diagram, selection: ItemId[]) {
  const parents = parentsOf(diagram)
  const names = new Map(diagram.groups?.map(({ id, name }) => [id, name]))
  const choices = (diagram.groups ?? []).flatMap(({ id }) => {
    const path = [id, ...(parents.get(id) ?? [])]
    if (path.some((group) => selection.includes(group))) return []
    if (!isInLimit(diagram, selection, id)) return []
    const label = path
      .toReversed()
      .map((group) => names.get(group))
      .join(' / ')
    return [{ value: id, label }]
  })
  return [
    { value: NO_GROUP, label: 'No group' },
    ...choices.sort((a, b) => a.label.localeCompare(b.label, 'en')),
  ]
}

/** One batch, without the items that are already there. */
export function moveOperations(diagram: Diagram, selection: ItemId[], choice: string): Operation[] {
  const group = choice === NO_GROUP ? null : choice
  return movedItems(diagram, selection)
    .filter((item) => (item.group ?? null) !== group)
    .map(({ id }) => ({ op: 'move_to_group', target: id, group }))
}
