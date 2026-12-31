import type { Diagram, ItemId } from '@/ipc'
import { agentOf } from '@/lib/agent-name'

/** Batches this close to each other are one message. */
const TOGETHER_MS = 10_000
const MOST_NAMES = 5

/** What one agent did in batches that came together. */
export type Work = {
  /** Another one for each message. */
  key: string
  actor: string
  /** The agent, as people know it. */
  by: string
  batches: number
  /** When the last batch came. */
  at: number
  /** What was added, changed or deleted, each one once. */
  ids: ItemId[]
  /** The names before, for what is deleted. */
  names: Map<ItemId, string>
  /** Its batches are still the last ones in the history. */
  canUndo: boolean
  isShown: boolean
  /** The window was hidden. */
  wasAway: boolean
}

export type Batch = { actor: string; revision: number; ids: ItemId[]; at: number; isAway: boolean }

/** Adds a batch, of an agent or of the person, to what is told. `diagram` is the one before it. */
export function withBatch(works: Work[], batch: Batch, diagram: Diagram): Work[] {
  const { actor, revision, ids, at, isAway } = batch
  const by = agentOf(actor)
  const isRecent = (work: Work) => at - work.at <= TOGETHER_MS || (isAway && work.wasAway)
  const others = works
    .filter((work) => work.actor !== actor && (work.isShown || isRecent(work)))
    .map((work) => ({ ...work, canUndo: false }))
  if (by === null) return others

  const last = works.find((work) => work.actor === actor && isRecent(work))
  const items = [...(diagram.components ?? []), ...(diagram.groups ?? [])]
  const names = items.flatMap(({ id, name }) => (ids.includes(id) ? [[id, name] as const] : []))
  const work: Work = {
    key: last?.key ?? `${actor} ${revision}`,
    actor,
    by,
    batches: (last?.batches ?? 0) + 1,
    at,
    ids: [...new Set([...(last?.ids ?? []), ...ids])],
    names: new Map([...names, ...(last?.names ?? [])]),
    canUndo: last?.canUndo ?? true,
    isShown: true,
    wasAway: isAway || (last?.wasAway ?? false),
  }
  return [...others, work]
}

/** "Claude Code changed 8 items". */
export function textOf({ by, ids, wasAway }: Work): string {
  // a title or a direction is not an item
  const what = ids.length === 0 ? 'the diagram' : `${ids.length} item${ids.length === 1 ? '' : 's'}`
  return `${wasAway ? 'Changes while you were away: ' : ''}${by} changed ${what}`
}

/** "Deleted: Redis, Worker", or `null`. A deleted connection has no name to say. */
export function deletedIn({ names }: Work, diagram: Diagram): string | null {
  const there = new Set(
    [...(diagram.components ?? []), ...(diagram.groups ?? [])].map(({ id }) => id),
  )
  const gone = [...names].flatMap(([id, name]) => (there.has(id) ? [] : [name]))
  if (gone.length === 0) return null
  const more = gone.length > MOST_NAMES ? ` and ${gone.length - MOST_NAMES} more` : ''
  return `Deleted: ${gone.slice(0, MOST_NAMES).join(', ')}${more}`
}
