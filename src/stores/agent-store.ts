import { create } from 'zustand'
import { commands, events } from '@/ipc'
import { agentName } from '@/lib/agent-name'

/** The names of the agents that are connected now, each one once. */
export const useAgentStore = create<{ agents: string[] }>(() => ({ agents: [] }))

/** Reads the agents, and again when one connects or leaves. Returns what stops it. */
export function followAgents(): () => void {
  const load = () =>
    commands.connectedAgents().then(
      (clients) => useAgentStore.setState({ agents: [...new Set(clients.map(agentName))].sort() }),
      // the page still says how to connect one
      () => {},
    )
  const listening = events.agentsChanged.listen(() => void load())
  void load()
  return () => {
    listening.then(
      (stop) => stop(),
      () => {},
    )
  }
}
