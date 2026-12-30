import { Bot, MousePointer2, Terminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { type AgentSetup, commands, errorMessage } from '@/ipc'
import { useAgentStore } from '@/stores/agent-store'
import { Abilities } from './abilities'
import { ClientCard } from './client-card'

const WARNINGS = {
  ready: null,
  missing:
    'The program that agents start is missing. Install Horizon again, and check that an antivirus did not remove it.',
  temporary:
    'Horizon runs from its disk image. Move it to your Applications folder first: this path will change.',
}

const CARDS = ['Claude Code', 'Cursor']

/** How to connect an AI client to Horizon. */
export function Agents() {
  const [setup, setSetup] = useState<AgentSetup | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const agents = useAgentStore((state) => state.agents)
  const others = agents.filter((name) => !CARDS.includes(name))
  const stateOf = (name: string) => (agents.includes(name) ? 'Connected' : undefined)

  useEffect(() => {
    commands.agentSetup().then(setSetup, (error) => setProblem(errorMessage(error)))
  }, [])

  const warning = problem ?? (setup ? WARNINGS[setup.place] : null)

  return (
    <div className="mx-auto max-w-293 px-8.75 pt-7.75 pb-8">
      <h1 className="font-semibold text-2xl">Connect an AI agent</h1>
      <p className="mt-4 text-muted-foreground">
        Your agent can draw, check and export diagrams in Horizon. Horizon itself never goes online.
      </p>
      <div className="mt-4 grid items-start gap-x-15 gap-y-4 min-[1152px]:grid-cols-[minmax(0,660px)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          {warning ? (
            <p role="alert" className="text-destructive">
              {warning}
            </p>
          ) : null}
          {setup ? (
            <>
              <ClientCard
                icon={Bot}
                name="Claude Code"
                hint="Run this in your terminal."
                text={setup.claude_code}
                state={stateOf('Claude Code')}
              />
              <ClientCard
                icon={MousePointer2}
                name="Cursor"
                hint="Add this to ~/.cursor/mcp.json."
                text={setup.cursor}
                state={stateOf('Cursor')}
              />
              <ClientCard
                icon={Terminal}
                name="Another MCP client"
                hint="Use this as the command, over stdio."
                text={setup.command}
                state={others.length > 0 ? `${others.join(', ')} connected` : undefined}
              />
            </>
          ) : null}
        </div>
        <Abilities />
      </div>
    </div>
  )
}
