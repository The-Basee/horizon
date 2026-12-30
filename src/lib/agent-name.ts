/** What the clients call themselves, and the name people know. */
const KNOWN = [
  { start: 'claude-code', name: 'Claude Code' },
  { start: 'cursor', name: 'Cursor' },
]

/** The name of an agent for a person. A client that is not known keeps the one it gives itself. */
export function agentName(client: string): string {
  const id = client.toLowerCase()
  return KNOWN.find(({ start }) => id.startsWith(start))?.name ?? client
}

/** The agent that made a change, as people know it. `null` when it was the person. */
export function agentOf(actor: string | null): string | null {
  const [, client] = actor?.match(/^agent:(.*)$/) ?? []
  return client === undefined ? null : agentName(client)
}
