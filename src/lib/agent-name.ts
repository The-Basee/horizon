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
