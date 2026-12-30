// Lays out the 20 benchmarks in both directions and prints one table. Fails when there is a defect.
// Run from the root: pnpm bench [part of a name]
import { benchmarkNames, check, layoutInNode, readBenchmark } from '../benchmarks/layout.ts'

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
