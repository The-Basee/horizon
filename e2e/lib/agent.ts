import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { onTestFinished } from 'vitest'
import { type Place, program } from './app.ts'

type Answer = { id?: number; result?: unknown; error?: { message: string } }

/** An AI client without its model: it sends what a recorded conversation has, and gives the answers. */
export async function openAgent({ env, log }: Place) {
  const bridge = spawn(program('horizon-mcp'), [], { env, stdio: ['pipe', 'pipe', log] })
  const { stdin, stdout } = bridge
  if (!stdin || !stdout) throw new Error('horizon-mcp has no input and output')
  onTestFinished(() => void bridge.kill())
  const waiting = new Map<number, (answer: Answer) => void>()
  createInterface({ input: stdout }).on('line', (line) => {
    const answer: Answer = JSON.parse(line)
    if (answer.id !== undefined) waiting.get(answer.id)?.(answer)
  })
  let last = 0
  const say = (message: object) =>
    stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  const ask = async (method: string, params: object) => {
    const id = ++last
    const answer = new Promise<Answer>((done) => waiting.set(id, done))
    say({ id, method, params })
    const { result, error } = await answer
    if (error) throw new Error(`${method}: ${error.message}`)
    return result
  }

  await ask('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'claude-code', version: '1' },
  })
  say({ method: 'notifications/initialized' })

  return {
    tools: async () => {
      const { tools } = (await ask('tools/list', {})) as { tools: { name: string }[] }
      return tools.map(({ name }) => name).sort()
    },
    /** The text of the answer, without what changes at each run. */
    call: async (name: string, args: object) => {
      const { content } = (await ask('tools/call', { name, arguments: args })) as {
        content: { text?: string }[]
      }
      return content.map(({ text }) => text ?? '').join('\n')
    },
  }
}
