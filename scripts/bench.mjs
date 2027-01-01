// Lays out the 20 benchmarks in both directions and prints one table. Fails when there is a defect.
// Run from the root: pnpm bench [part of a name], pnpm bench --changes for the small changes of benchmarks/changes/,
// or pnpm bench --pins for components moved by hand
import { changeNames, layOutChange } from '../benchmarks/changes.ts'
import { benchmarkNames, check, layoutInNode, readBenchmark } from '../benchmarks/layout.ts'
import { layOutPins, PINNED } from '../benchmarks/pins.ts'

if (process.argv.includes('--changes')) {
  await benchChanges()
  process.exit()
}

if (process.argv.includes('--pins')) {
  await benchPins()
  process.exit()
}

const only = process.argv[2] ?? ''
const names = benchmarkNames.filter((name) => name.includes(only))
if (names.length === 0) {
  console.error(`No benchmark has "${only}" in its name`)
  process.exit(1)
}

// the first layout also starts the engine: it would make the first line slow
await layoutInNode(readBenchmark(names[0]))

const rows = []
const problems = []
for (const direction of ['LR', 'TB'])
  for (const name of names) {
    const diagram = { ...readBenchmark(name), direction }
    const start = performance.now()
    const geometry = await layoutInNode(diagram)
    const ms = Math.round(performance.now() - start)
    const { defects, metrics } = check(diagram, geometry)
    const { w, h } = geometry.bounds
    rows.push({ name, direction, defects: defects.length, crossings: metrics.crossings, bends: metrics.bends, 'labels on arrows': metrics.labelsOnArrows, size: `${w} x ${h}`, ms })
    problems.push(...defects.map(({ code, items }) => `${name} ${direction}: ${code} ${items.join(' ')}`))
  }

console.table(rows)
const total = (key) => rows.reduce((sum, row) => sum + row[key], 0)
console.log(`${problems.length} defects, ${total('crossings')} crossings, ${total('bends')} bends, slowest ${Math.max(...rows.map((row) => row.ms))} ms`)
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}

async function benchChanges() {
  await layOutChange(changeNames[0])
  const rows = []
  for (const name of changeNames) {
    const { before, after, next, moved, part, ms } = await layOutChange(name)
    const { defects } = check(after, next)
    rows.push({ name, components: before.components.length, moved, '%': Math.round(part * 100), defects: defects.length, ms: Math.round(ms) })
  }
  console.table(rows)
  const defects = rows.reduce((sum, row) => sum + row.defects, 0)
  const calm = rows.filter((row) => row['%'] < 20).length
  console.log(`${defects} defects, ${calm} of ${rows.length} move fewer than 20 % of the components, slowest ${Math.max(...rows.map((row) => row.ms))} ms`)
  process.exitCode = defects > 0 || calm < rows.length * 0.8 ? 1 : 0
}

async function benchPins() {
  const rows = []
  for (const name of Object.keys(PINNED)) {
    const { diagram, dropped, tidied, ms } = await layOutPins(name)
    const [drop, tidy] = [dropped, tidied].map((geometry) => check(diagram, geometry).defects.length)
    rows.push({ name, 'defects after the drop': drop, 'defects after Tidy up': tidy, ms: Math.round(ms) })
  }
  console.table(rows)
  process.exitCode = rows.some((row) => row['defects after the drop'] + row['defects after Tidy up'] > 0) ? 1 : 0
}
