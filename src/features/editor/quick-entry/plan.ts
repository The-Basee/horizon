import type { Component, Diagram, ItemId, KitHit, Operation } from '@/ipc'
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
  name: string
  /** What finds it: its name, and what was typed for a new one. */
  forms: string[]
  icon: string | null | undefined
  subtitle: string | null | undefined
  isRenewed: boolean
}
export type Question = { key: string; name: string; candidates: Entry[]; chosen: Entry | undefined }
export type Plan = {
  operations: Operation[]
  /** What the text creates or uses, in its order. */
  used: Entry[]
  /** More than one item has the name: nothing is created before the person chooses. */
  questions: Question[]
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
  const entries = (diagram.components ?? []).map(known)
  const used = new Set<Entry>()
  const questions = new Map<string, Question>()

  /** The only one, the chosen one, or the first one until the person has chosen. */
  const choose = (key: string, name: string, candidates: Entry[]) => {
    if (candidates.length < 2) return candidates[0]
    const chosen = candidates.find(({ id }) => id === choices[key])
    questions.set(key, { key, name, candidates, chosen })
    return chosen ?? candidates[0]
  }
  const add = (entry: Pick<Entry, 'name' | 'icon'>, typed: string): Entry => {
    const id = `c${entries.filter(({ isNew }) => isNew).length}`
    const forms = [normal(typed), normal(entry.name)]
    const added = { ...entry, id, forms, subtitle: null, isNew: true, isRenewed: false }
    entries.push(added)
    return added
  }

  const entryOf = ({ name, subtitle }: Item): Entry => {
    const hit = hits.get(name)
    const product = hit && !DRAWINGS.includes(hit.pack ?? '') ? hit : null
    const finalName = nameOf(name, product)
    const asked = [normal(name), normal(finalName)]
    const byName = entries.filter(({ forms }) => forms.some((form) => asked.includes(form)))
    // with a version, another component of the same product is not what was asked
    const byIcon = entries.filter(({ icon }) => finalName === product?.name && icon === product.key)
    const same = byName.length > 0 ? byName : byIcon
    const entry = choose(normal(name), name, same) ?? add({ name: finalName, icon: hit?.key }, name)
    if (subtitle && entry.subtitle !== subtitle) {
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
    ...entries.flatMap(componentOperation),
    ...entries.flatMap(changeOperations),
    ...connections,
  ]
  return { operations, used: [...used], questions: [...questions.values()] }
}

function known({ id, name, icon, subtitle }: Component): Entry {
  return { id, name, icon, subtitle, forms: [normal(name)], isNew: false, isRenewed: false }
}

function componentOperation({ id, name, subtitle, icon, isNew }: Entry): Operation[] {
  return isNew ? [{ op: 'add_component', ref: id, name, subtitle, icon }] : []
}

function changeOperations({ id, subtitle, isNew, isRenewed }: Entry): Operation[] {
  return !isNew && isRenewed ? [{ op: 'update_component', target: id, patch: { subtitle } }] : []
}
