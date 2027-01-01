import type { Component, Copied, CopiedAsset, Diagram, Group, ItemId, Mark, Operation } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import { moved } from '../draw/edit'
import { MOST_LEVELS } from '../groups/make-group'

/** How far a drawing is from the one it was copied from, so that both are seen. */
const BESIDE = { x: 24, y: 24 }
const refOf = (id: ItemId) => `copy-${id}`

/** What another program receives of it: the names, one per line. */
export const textOf = ({ groups, components }: Copied) =>
  [...groups, ...components].map(({ name }) => name).join('\n') || 'Drawing'

/** What is chosen, with all that the groups hold. `null` when there is nothing to copy. */
export function copyOf(
  diagram: Diagram,
  selection: ItemId[],
  marks: Mark[],
  images: CopiedAsset[],
): Copied | null {
  const parents = parentsOf(diagram)
  const isIn = (id: ItemId) =>
    [id, ...(parents.get(id) ?? [])].some((one) => selection.includes(one))
  const alone = <Item extends Group | Component>(item: Item): Item =>
    item.group && isIn(item.group) ? item : { ...item, group: null }
  const depth = ({ id }: Group) => parents.get(id)?.length ?? 0
  // a group that holds another one comes first
  const groups = (diagram.groups ?? [])
    .filter(({ id }) => isIn(id))
    .sort((a, b) => depth(a) - depth(b))
    .map(alone)
  const components = (diagram.components ?? []).filter(({ id }) => isIn(id)).map(alone)
  const items = [...groups, ...components]
  if (items.length === 0 && marks.length === 0) return null

  const has = (id: ItemId) => items.some((item) => item.id === id)
  return {
    horizon: 1,
    groups,
    components,
    // only those between two copied items
    connections: (diagram.connections ?? []).filter(({ from, to }) => has(from) && has(to)),
    marks,
    assets: images.filter(({ id }) => items.some(({ icon }) => icon === id)),
  }
}

/** The closest group that holds the selection. A copy goes beside the group it was made from, and not inside. */
export function targetOf(copied: Copied, diagram: Diagram, selection: ItemId[]): ItemId | null {
  const parents = parentsOf(diagram)
  const isGroup = (id: ItemId) => diagram.groups?.some((group) => group.id === id)
  const isCopied = (id: ItemId) => copied.groups.some((group) => group.id === id)
  const [first = [], ...others] = selection
    .filter((id) => parents.has(id))
    .map((id) =>
      [...(isGroup(id) ? [id] : []), ...(parents.get(id) ?? [])].filter((one) => !isCopied(one)),
    )
  return first.find((id) => others.every((holders) => holders.includes(id))) ?? null
}

/** Do the copied groups stay in the limit inside this one? */
export function fits(copied: Copied, diagram: Diagram, target: ItemId | null): boolean {
  const inside = parentsOf({ groups: copied.groups })
  const levels = Math.max(0, ...copied.groups.map(({ id }) => (inside.get(id)?.length ?? 0) + 1))
  const outside = target ? (parentsOf(diagram).get(target)?.length ?? 0) + 1 : 0
  return levels === 0 || levels + outside <= MOST_LEVELS
}

/** One batch, without a place: the layout finds one. */
export function pasteOperations(
  { groups, components, connections }: Copied,
  target: ItemId | null,
): Operation[] {
  const holder = (group: ItemId | null | undefined) => (group ? refOf(group) : target)
  return [
    ...groups.map(
      ({ id, group, ...rest }): Operation => ({
        op: 'add_group',
        ref: refOf(id),
        ...rest,
        group: holder(group),
      }),
    ),
    ...components.map(
      ({ id, group, pin: _, ...rest }): Operation => ({
        op: 'add_component',
        ref: refOf(id),
        ...rest,
        group: holder(group),
      }),
    ),
    ...connections.map(
      ({ id: _, from, to, ...rest }): Operation => ({
        op: 'connect',
        from: refOf(from),
        to: refOf(to),
        ...rest,
      }),
    ),
  ]
}

/** The new items at the top of what was pasted. */
export const pastedItems = (
  { groups, components }: Copied,
  created: Record<string, ItemId>,
): ItemId[] =>
  [...groups, ...components].flatMap(({ id, group }) => (group ? [] : (created[refOf(id)] ?? [])))

/** The drawings with new ids. An arrow holds on to the copies, and lets go of what was not copied. */
export function pasteMarks({ marks }: Copied, created: Record<string, ItemId>): Mark[] {
  const ids = new Map(marks.map(({ id }) => [id, crypto.randomUUID() as string]))
  return marks.map((mark) => {
    const { shape, ...rest } = moved(mark, BESIDE)
    const id = ids.get(mark.id) ?? mark.id
    if (mark.shape.type !== 'arrow' || shape.type !== 'arrow') return { ...rest, shape, id }
    const onCopy = (end: typeof mark.shape.from) => {
      const to = end && (ids.get(end.id) ?? created[refOf(end.id)])
      return end && to ? { ...end, id: to } : null
    }
    return {
      ...rest,
      id,
      shape: { ...shape, from: onCopy(mark.shape.from), to: onCopy(mark.shape.to) },
    }
  })
}
