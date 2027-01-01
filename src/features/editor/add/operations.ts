import type { Diagram, ItemId, KitHit, Operation } from '@/ipc'
import { parentsOf } from '@/layout/tree'
import { formOfPack } from '@/lib/form-of-pack'

/** The `ref` of the new component inside its batch. */
export const NEW = 'new'

/** `PostgreSQL 16 | main database`: a name, then an optional subtitle. */
export function readText(text: string): { name: string; subtitle: string | null } {
  const [name = '', ...rest] = text.split('|')
  return { name: name.trim(), subtitle: rest.join('|').trim() || null }
}

/** The name of the icon, with what was typed after it: `postg` is "PostgreSQL", and `postgres 16` "PostgreSQL 16". */
export function nameOf(typed: string, hit: KitHit | null): string {
  if (!hit) return typed
  if (typed.toLowerCase().startsWith(`${hit.name.toLowerCase()} `)) {
    return hit.name + typed.slice(hit.name.length)
  }
  // found by another name or with a typing error: what follows is only sure when it is a version
  const version = typed.match(/\s(v?\d[\w.]*)$/i)?.[1]
  return version && !hit.name.endsWith(version) ? `${hit.name} ${version}` : hit.name
}

/** Where the new component goes, and what can be connected to it. An item that was removed meanwhile is left out. */
export function around(
  diagram: Diagram,
  selection: ItemId[],
): { group: ItemId | null; from: ItemId[] } {
  const parents = parentsOf(diagram)
  const groups = new Set(diagram.groups?.map(({ id }) => id))
  const from = selection.filter((id) => parents.has(id))
  // a selected group holds the new component itself
  const [first = [], ...others] = from.map((id) => {
    const holders = parents.get(id) ?? []
    return groups.has(id) ? [id, ...holders] : holders
  })
  const group = first.find((id) => others.every((holders) => holders.includes(id))) ?? null
  // the core refuses a connection between a group and its own member
  const holders = group ? [group, ...(parents.get(group) ?? [])] : []
  return { group, from: from.filter((id) => !holders.includes(id)) }
}

interface Addition {
  /** What was typed, with its subtitle. */
  text: string
  /** `null`: a generic component. */
  hit: KitHit | null
  group: ItemId | null
  /** The items to connect to the new component. */
  from: ItemId[]
}

/** One batch, so that one undo takes back the component and its connections. */
export function addOperations({ text, hit, group, from }: Addition): Operation[] {
  const { name, subtitle } = readText(text)
  return [
    {
      op: 'add_component',
      ref: NEW,
      name: nameOf(name, hit),
      subtitle,
      icon: hit?.key,
      form: formOfPack(hit?.pack),
      group,
    },
    ...from.map((id): Operation => ({ op: 'connect', from: id, to: NEW })),
  ]
}
