import type { Diagram, ItemId } from '@/ipc'

const LABELS = ['HTTPS', 'REST', 'gRPC', 'SQL', 'WebSocket', 'events']
/** What the name or the icon of an end says about its connection. */
const LIKELY: [RegExp, string][] = [
  [/sql|maria|oracle|cockroach|database|\bdb\b/i, 'SQL'],
  [/kafka|rabbit|pulsar|\bnats\b|queue|\bbus\b|broker|topic/i, 'events'],
  [/browser|\bweb\b|mobile|client/i, 'HTTPS'],
]

/** The usual labels, those that fit the two ends of a connection first. */
export function suggestLabels(diagram: Diagram, id: ItemId): string[] {
  const connection = diagram.connections?.find((item) => item.id === id)
  if (!connection) return []
  const { from, to, kind } = connection
  const ends = [...(diagram.groups ?? []), ...(diagram.components ?? [])]
    .filter((item) => item.id === from || item.id === to)
    .map(({ name, icon }) => `${name} ${icon ?? ''}`)
    .join(' ')
  const likely = LIKELY.flatMap(([words, label]) => (words.test(ends) ? label : []))
  return [...new Set([...(kind === 'async' ? ['events'] : []), ...likely, ...LABELS])]
}
