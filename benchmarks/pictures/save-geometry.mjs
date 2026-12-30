// Saves where the layout puts the items of each benchmark, so that a picture only changes with the drawing.
// Run: node benchmarks/pictures/save-geometry.mjs
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { benchmarkNames, layoutInNode, readBenchmark } from '../layout.ts'

const here = dirname(fileURLToPath(import.meta.url))
for (const name of benchmarkNames) {
  const geometry = await layoutInNode(readBenchmark(name))
  writeFileSync(join(here, `${name}.geometry.json`), `${JSON.stringify(geometry)}\n`)
}
