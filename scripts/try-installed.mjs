// Uses an installed Horizon as an AI client does: it starts the closed app, finds icons, draws and gets the picture.
// Run: node scripts/try-installed.mjs <path of the installed horizon-mcp> [--kept]
// --kept: the project of an earlier run must still be there. It writes in the data of the person who runs it.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const [program, option] = process.argv.slice(2)
const PROJECT = 'Installer check'

const agent = spawn(program, { stdio: ['pipe', 'pipe', 'inherit'] })
const answers = createInterface({ input: agent.stdout })[Symbol.asyncIterator]()
let last = 0

function fail(reason) {
  console.error(`FAILED: ${reason}`)
  agent.kill()
  process.exit(1)
}

agent.on('error', (error) => fail(error.message))
setTimeout(() => fail('no answer in 90 seconds'), 90_000).unref()

const send = (message) => agent.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)

async function ask(method, params) {
  last += 1
  send({ id: last, method, params })
  while (true) {
    const { value, done } = await answers.next()
    if (done) fail(`horizon-mcp stopped during ${method}`)
    const answer = JSON.parse(value)
    if (answer.id === last) return answer.result ?? fail(JSON.stringify(answer.error))
  }
}

async function call(name, args = {}) {
  const start = Date.now()
  const { content, isError } = await ask('tools/call', { name, arguments: args })
  const text = content.map((part) => part.text ?? `<${part.mimeType}>`).join('\n')
  console.log(`${name}, ${Date.now() - start} ms\n${text}\n`)
  if (isError) fail(`${name} was refused`)
  return { content, text }
}

await ask('initialize', {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'try-installed', version: '1' },
})
send({ method: 'notifications/initialized' })

const { text: projects } = await call('list_projects')
if (option === '--kept' && !projects.includes(PROJECT)) fail('the project of the earlier run is gone')

const { text: opened } = await call('open_project', { name: PROJECT, create: true })
const project_id = opened.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0] ?? fail('no project')

const { text: icons } = await call('search_kit', { project_id, texts: ['postgres'] })
if (!icons.includes('postgresql')) fail('the kit is not in the installer')

if (option !== '--kept') {
  await call('edit_diagram', {
    project_id,
    operations: [
      { op: 'add_component', ref: 'api', name: 'REST API', icon: 'go' },
      { op: 'add_component', ref: 'db', name: 'PostgreSQL 16', icon: 'postgresql' },
      { op: 'connect', from: 'api', to: 'db', label: 'SQL' },
    ],
  })
}
const { text: diagram } = await call('get_diagram', { project_id })
if (!diagram.includes('PostgreSQL 16')) fail('the diagram is gone')

const { content } = await call('render_diagram', { project_id })
if (!content.some((part) => part.mimeType === 'image/png')) fail('no picture')

console.log('It works.')
agent.kill()
process.exit(0)
