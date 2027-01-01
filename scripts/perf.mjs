// Measures the speed and the size of a release build, and fails when a limit is passed or a value got 25 % worse.
// Run from the root, with the window in view: node scripts/perf.mjs. More in perf/README.md.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { LIMITS, median, problems } from '../perf/compare.mjs'
import { diagramOf, operationsFor } from '../perf/diagram.mjs'

const { values: options } = parseArgs({
  options: {
    'no-build': { type: 'boolean' },
    save: { type: 'boolean' },
    slow: { type: 'string', default: '0' },
    memory: { type: 'string' },
    installer: { type: 'string' },
  },
})
if (process.platform === 'win32') throw new Error('this script finds the processes of the app as macOS and Linux show them')

const RUNS = 5
const PROGRAMS = resolve(process.env.CARGO_TARGET_DIR ?? 'target', 'perf')
const BASELINE = 'perf/baseline.json'
const computer = process.env.CI ? 'ci' : cpus()[0].model
/** One start of the app, with all it has to do. The server draws without a graphics card, beside other jobs. */
const LONGEST_MS = computer === 'ci' ? 300_000 : 40_000
const run = (command, args) => execFileSync(command, args, { stdio: ['ignore', 'inherit', 'inherit'] })
const wait = (ms) => new Promise((next) => setTimeout(next, ms))

if (!options['no-build']) {
  run('pnpm', ['exec', 'vite', 'build', '--logLevel', 'warn'])
  const features = 'horizon/perf,tauri/custom-protocol'
  run('cargo', ['build', '--profile', 'perf', '--package', 'horizon', '--package', 'horizon-mcp', '--features', features])
}
if (!existsSync('kit/kit.db')) run('pnpm', ['kit:build'])
// a release build reads the kit beside the app
copyFileSync('kit/kit.db', join(PROGRAMS, 'kit.db'))

const places = []
const started = new Set()
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1))
process.on('exit', () => {
  for (const app of started) app.kill('SIGKILL')
  const inBackground = appOfAgent()
  if (inBackground) process.kill(inBackground)
  for (const place of places) rmSync(place, { recursive: true, force: true })
})

/** A folder for the data of one copy of the app. In /tmp on macOS: the path of a socket has at most 104 characters. */
function newPlace(from) {
  const place = mkdtempSync(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'horizon-perf-'))
  places.push(place)
  if (from) cpSync(from, place, { recursive: true })
  mkdirSync(join(place, 'downloads'), { recursive: true })
  return place
}

/** Opens the app, lets perf/page.js do the job, and answers what it says. */
async function play(from, job, turnsLeft = 4) {
  const place = newPlace(from)
  const page = join(place, 'page.js')
  const text = readFileSync('perf/page.js', 'utf8')
  writeFileSync(page, `const job = ${JSON.stringify({ ...job, isServer: computer === 'ci', startedAt: Date.now() })}\n${text}`)
  const app = spawn(join(PROGRAMS, 'horizon'), [], {
    env: { ...process.env, HORIZON_DATA_DIR: place, HORIZON_PERF_PAGE: page },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  started.add(app)
  const since = Date.now()
  const steps = []
  const ended = new Promise((done) => app.once('exit', done))
  const answer = await Promise.race([
    new Promise((done) =>
      createInterface({ input: app.stdout }).on('line', (line) => {
        const said = JSON.parse(line)
        if (said.step) steps.push(`${Date.now() - since} ms ${said.step}`)
        else done(said)
      }),
    ),
    ended.then((code) => ({ error: `the app stopped with ${code}` })),
    wait(LONGEST_MS).then(() => ({ error: 'no answer. Is the window in view, and the screen unlocked?' })),
  ])
  app.kill()
  await ended
  started.delete(app)
  if (answer.isHidden && turnsLeft > 0) {
    console.warn('The window was hidden by another one: this start is measured again')
    return play(from, job, turnsLeft - 1)
  }
  if (answer.error) throw new Error(`${answer.error}\n${steps.join('\n')}`)
  if (process.env.PERF_STEPS) console.log(steps.join('\n'))
  return { place, said: answer.ok }
}

/** An AI client, as horizon-mcp sees one. */
function connectAgent(place) {
  const program = spawn(join(PROGRAMS, 'horizon-mcp'), [], {
    env: { ...process.env, HORIZON_DATA_DIR: place },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  started.add(program)
  const waiting = new Map()
  createInterface({ input: program.stdout }).on('line', (line) => {
    const { id, result, error } = JSON.parse(line)
    waiting.get(id)?.({ result, error })
  })
  let last = 0
  const send = (message) => program.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  const ask = async (method, params) => {
    const id = ++last
    const answer = new Promise((done) => waiting.set(id, done))
    send({ id, method, params })
    const { result, error } = await answer
    if (error || result.isError) throw new Error(`${method}: ${JSON.stringify(error ?? result.content).slice(0, 500)}`)
    return result
  }
  return {
    start: async () => {
      await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'perf', version: '1' } })
      send({ method: 'notifications/initialized' })
    },
    call: (name, args) => ask('tools/call', { name, arguments: args }),
    close: () => {
      program.kill()
      started.delete(program)
    },
  }
}

const processes = () =>
  execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,args='], { encoding: 'utf8', maxBuffer: 1e8 })
    .trim()
    .split('\n')
    .map((line) => {
      const [, pid, parent, kb, args] = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)
      return { pid: Number(pid), parent: Number(parent), kb: Number(kb), args }
    })
/** The app that horizon-mcp started: this script is not its parent. */
const appOfAgent = () => processes().find(({ args }) => args === `${join(PROGRAMS, 'horizon')} --background`)?.pid
async function stopAppOfAgent() {
  const pid = appOfAgent()
  if (pid) process.kill(pid)
  while (appOfAgent()) await wait(20)
}

const projectIdIn = (answer) => JSON.stringify(answer).match(/[0-9a-f]{8}-[0-9a-f-]{27}/)[0]
const addOne = (name) => [{ op: 'add_component', name, icon: 'redis' }]

async function agent(seeded) {
  const client = connectAgent(newPlace(seeded))
  try {
    await client.start()
    const start = performance.now()
    const project_id = projectIdIn(await client.call('open_project', { name: 'Perf 40' }))
    const agentClosed = performance.now() - start
    const then = performance.now()
    await client.call('edit_diagram', { project_id, operations: addOne('Measured') })
    await client.call('render_diagram', { project_id })
    return { agentClosed, agentOpen: performance.now() - then }
  } finally {
    client.close()
    await stopAppOfAgent()
  }
}

/** Always the same work, done just before: how fast this computer is today. */
function calculate() {
  const start = performance.now()
  const numbers = Float64Array.from({ length: 400_000 }, (_, index) => (index * 7919) % 400_009)
  numbers.sort((a, b) => Math.sin(a) - Math.sin(b))
  return performance.now() - start
}

async function layouts() {
  const { readBenchmark } = await import('../benchmarks/layout.ts')
  const { changeNames, layOutChange } = await import('../benchmarks/changes.ts')
  const dense = readBenchmark('l5-dense')
  await layoutInNode(dense)
  const layout = []
  for (let turn = 0; turn < RUNS; turn++) {
    const start = performance.now()
    await layoutInNode(dense)
    layout.push(performance.now() - start)
  }
  // in rounds: something else that runs for a moment is then in one time of a change, and not in all
  const times = changeNames.map(() => [])
  for (let turn = 0; turn < RUNS; turn++)
    for (const [index, name] of changeNames.entries()) times[index].push((await layOutChange(name)).ms)
  return { layout: median(layout), change: Math.max(...times.map(median)) }
}

/** The processes of the app. macOS starts the ones of the web view, so they are not its children: they are the new ones. */
function processesOfApp(before) {
  const app = appOfAgent()
  const isOurs = (it) =>
    it.pid === app || it.parent === app || (/WebKit/.test(it.args) && !before.has(it.pid)) || it.args === join(PROGRAMS, 'horizon-mcp')
  return processes().filter(isOurs).map(({ pid }) => pid)
}

/** In MB. `shown` is what \`ps\` says: it counts shared memory once for each process, and forgets what macOS compressed. */
function memoryOf(pids) {
  const shown = processes().filter(({ pid }) => pids.includes(pid)).reduce((sum, { kb }) => sum + kb, 0) / 1000
  if (process.platform !== 'darwin') return { used: shown, shown }
  // what the Activity Monitor shows
  const text = execFileSync('footprint', pids.flatMap((pid) => ['-p', String(pid)]), { encoding: 'utf8', maxBuffer: 1e8 })
  const units = { B: 1e-6, KB: 1e-3, MB: 1, GB: 1e3 }
  const used = [...text.matchAll(/phys_footprint: (\d+) (\w+)/g)].reduce((sum, [, size, unit]) => sum + size * units[unit], 0)
  return { used, shown }
}

/** An agent that changes the diagram each minute. */
async function measureMemory(minutes, seeded) {
  const before = new Set(processes().map(({ pid }) => pid))
  const client = connectAgent(newPlace(seeded))
  try {
    await client.start()
    const project_id = projectIdIn(await client.call('open_project', { name: 'Perf 40' }))
    const seen = []
    let pids
    for (let minute = 0; minute < minutes; minute++) {
      await client.call('edit_diagram', { project_id, operations: addOne(`Minute ${minute}`) })
      await client.call('render_diagram', { project_id })
      // once: another app can open a web view during the hour
      pids ??= processesOfApp(before)
      await wait(60_000)
      const { used, shown } = memoryOf(pids)
      seen.push(Math.round(used))
      console.log(`minute ${minute + 1}: ${seen.at(-1)} MB, ${Math.round(shown)} MB in ps`)
    }
    return seen.at(-1)
  } finally {
    client.close()
    await stopAppOfAgent()
  }
}

const { layoutInNode } = await import('../benchmarks/layout.ts')
const diagrams = []
for (const count of [40, 100, 500]) {
  const operations = operationsFor(count)
  diagrams.push({ count, ...operations, geometry: JSON.stringify(await layoutInNode(diagramOf(operations))) })
}
const { place: seeded } = await play(null, { kind: 'seed', diagrams })

const now = { commit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(), computer, values: {} }
const more = {}
if (options.memory) {
  now.calculation = calculate()
  now.values.memory = await measureMemory(Number(options.memory), seeded)
} else {
  const runs = []
  const calculations = []
  for (let turn = 0; turn < RUNS; turn++) {
    calculations.push(calculate())
    const { said: window } = await play(seeded, { kind: 'measure', slow: Number(options.slow), isLarge: turn === 0 })
    runs.push({ ...window, ...(await agent(seeded)) })
  }
  now.calculation = Math.round(median(calculations))
  for (const name of Object.keys(runs.at(-1))) now.values[name] = median(runs.map((it) => it[name]))
  Object.assign(now.values, await layouts())
  for (const name of Object.keys(runs[0])) if (!(name in now.values)) more[name] = runs[0][name]
  if (options.installer) now.values[options.installer.endsWith('.AppImage') ? 'appImage' : 'installer'] = statSync(options.installer).size / 1e6
}
for (const [name, value] of Object.entries(now.values)) now.values[name] = Math.round(value * 10) / 10

const baselines = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {}
const saved = baselines[computer]
console.table(
  Object.entries(now.values).map(([name, value]) => {
    const { what, limit, unit } = LIMITS[name]
    return { measure: what, value, limit, saved: saved?.values[name], unit }
  }),
)
if (Object.keys(more).length > 0) console.log('500 components, no limit:', more)
writeFileSync(join(PROGRAMS, 'results.json'), `${JSON.stringify(now, null, 2)}\n`)

if (options.save) {
  baselines[computer] = { ...now, values: { ...saved?.values, ...now.values } }
  writeFileSync(BASELINE, `${JSON.stringify(baselines, null, 2)}\n`)
}
if (!saved) console.warn(`${process.env.CI ? '::warning::' : ''}No saved values for "${computer}", so nothing can be worse. --save writes them in ${BASELINE}`)
const found = problems(now, saved, { isReference: !process.env.CI })
if (found.length > 0) console.error(found.join('\n'))
process.exit(found.length > 0 ? 1 : 0)
