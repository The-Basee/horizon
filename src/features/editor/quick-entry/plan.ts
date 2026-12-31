import type { Component, Diagram, Group, ItemId, KitHit, Operation } from '@/ipc'
import { nameOf } from '../add/operations'
import type { Item, Line } from './parse'

/** The icon of each name that the kit has, by the name that was typed. */
export type Hits = ReadonlyMap<string, KitHit>
/** What the person chose between items with the same name, by `Question.key`. */
export type Choices = Readonly<Record<string, ItemId>>

/** An item that the text names: of the diagram, or a new one, whose id is its `ref`. */
export type Entry = {
  id: ItemId
  isNew: boolean
  isGroup: boolean
  name: string
  /** What finds it: its name, and what was typed for a new one. */
  forms: string[]
  icon: string | null | undefined
  subtitle: string | null | undefined
  /** Where it is, or where the text puts it. */
  group: ItemId | null
  isMoved: boolean
  isRenewed: boolean
}
export type Question = { key: string; name: string; candidates: Entry[]; chosen: Entry | undefined }
export type Plan = {
  operations: Operation[]
  /** What the text creates or uses, in its order. */
  used: Entry[]
  /** More than one item has the name: nothing is created before the person chooses. */
  questions: Question[]
  nameOfGroup: (id: ItemId | null) => string | null
}

/** Packs of drawings and not of products: what was typed says more than the name of the icon. */
const DRAWINGS = ['generic', 'interface']

/** The same as `normal` of the kit: `Next.js`, `next js` and `NEXTJS` are one name. */
export function normal(text: string): string {
  const letters = text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]/gu, '')
  return letters || text.trim()
}

/** Every name to look for in the kit. */
export function namesOf(lines: Line[]): string[] {
  return [...new Set(lines.flatMap(({ steps }) => steps.flat().map(({ name }) => name)))]
}

/** One batch for all the lines, so that one undo takes everything back. */
export function planOf(lines: Line[], diagram: Diagram, hits: Hits, choices: Choices): Plan {
  const entries = [
    ...(diagram.groups ?? []).map((group) => known(group, true)),
    ...(diagram.components ?? []).map((component) => known(component, false)),
  ]
  const used = new Set<Entry>()
  const questions = new Map<string, Question>()

  /** The only one, the chosen one, or the first one until the person has chosen. */
  const choose = (key: string, name: string, candidates: Entry[]) => {
    if (candidates.length < 2) return candidates[0]
    const chosen = candidates.find(({ id }) => id === choices[key])
    questions.set(key, { key, name, candidates, chosen })
    return chosen ?? candidates[0]
  }
  const add = (entry: Pick<Entry, 'name' | 'icon' | 'isGroup'>, typed: string): Entry => {
    const { name, isGroup } = entry
    const count = entries.filter((other) => other.isNew && other.isGroup === isGroup).length
    const forms = [normal(typed), normal(name)]
    const id = `${isGroup ? 'g' : 'c'}${count}`
    const flags = { isNew: true, isMoved: false, isRenewed: false }
    const added = { ...entry, id, forms, subtitle: null, group: null, ...flags }
    entries.push(added)
    return added
  }

  const groupOf = (name: string): Entry => {
    const same = entries.filter(({ isGroup, forms }) => isGroup && forms.includes(normal(name)))
    const group =
      choose(`group ${normal(name)}`, name, same) ?? add({ name, icon: null, isGroup: true }, name)
    used.add(group)
    return group
  }

  const entryOf = ({ name, subtitle, group: groupName }: Item): Entry => {
    const group = groupName === null ? null : groupOf(groupName)
    const hit = hits.get(name)
    const product = hit && !DRAWINGS.includes(hit.pack ?? '') ? hit : null
    // with a group: what is already in it, then what is in no group
    const fits = (found: Entry[]) => {
      if (!group) return found
      const inside = found.filter((entry) => entry.group === group.id)
      return inside.length > 0 ? inside : found.filter((entry) => !entry.group && entry !== group)
    }
    const finalName = nameOf(name, product)
    const asked = [normal(name), normal(finalName)]
    const byName = fits(entries.filter(({ forms }) => forms.some((form) => asked.includes(form))))
    // with a version, another component of the same product is not what was asked
    const byIcon = fits(
      entries.filter(({ icon }) => finalName === product?.name && icon === product.key),
    )
    const same = byName.length > 0 ? byName : byIcon
    const entry =
      choose(`${group?.id ?? ''} ${normal(name)}`, name, same) ??
      add({ name: finalName, icon: hit?.key, isGroup: false }, name)
    if (group && entry.group !== group.id) {
      entry.group = group.id
      entry.isMoved = true
    }
    if (subtitle && !entry.isGroup && entry.subtitle !== subtitle) {
      entry.subtitle = subtitle
      entry.isRenewed = true
    }
    used.add(entry)
    return entry
  }

  const connections = lines.flatMap(({ steps, links, label }) => {
    const ends = steps.map((items) => items.map((item) => entryOf(item).id))
    return links.flatMap((kind, index) =>
      (ends[index] ?? []).flatMap((from) =>
        (ends[index + 1] ?? []).map((to): Operation => ({ op: 'connect', from, to, kind, label })),
      ),
    )
  })
  const operations = [
    ...entries.flatMap(groupOperation),
    ...entries.flatMap(componentOperation),
    ...entries.flatMap(changeOperations),
    ...connections,
  ]
  const nameOfGroup = (id: ItemId | null) => entries.find((entry) => entry.id === id)?.name ?? null
  return { operations, used: [...used], questions: [...questions.values()], nameOfGroup }
}

function known(item: Component | Group, isGroup: boolean): Entry {
  const { id, name, icon, group = null } = item
  const subtitle = 'subtitle' in item ? item.subtitle : null
  const flags = { isNew: false, isMoved: false, isRenewed: false }
  return { id, name, icon, group, subtitle, isGroup, forms: [normal(name)], ...flags }
}

function groupOperation({ id, name, isNew, isGroup }: Entry): Operation[] {
  return isNew && isGroup ? [{ op: 'add_group', ref: id, name }] : []
}

function componentOperation({ id, name, subtitle, icon, group, ...entry }: Entry): Operation[] {
  if (!entry.isNew || entry.isGroup) return []
  return [{ op: 'add_component', ref: id, name, subtitle, icon, group }]
}

/** After everything new is there: an item can go in a group of the same text. */
function changeOperations({ id, group, subtitle, ...entry }: Entry): Operation[] {
  if (entry.isNew && !entry.isGroup) return []
  return [
    ...(entry.isMoved ? [{ op: 'move_to_group', target: id, group } as const] : []),
    ...(entry.isRenewed
      ? [{ op: 'update_component', target: id, patch: { subtitle } } as const]
      : []),
  ]
}
