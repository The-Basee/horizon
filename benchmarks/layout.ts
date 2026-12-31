// The layout outside the app, for the tests and `pnpm bench`: the real engine, with the fonts of the app.
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import tokens from '../docs/design/tokens.json' with { type: 'json' }
import type { Diagram } from '../src/ipc/index.ts'
import type { Placed } from '../src/layout/changes.ts'
import { type CheckOptions, checkLayout } from '../src/layout/check/check-layout.ts'
import { connectElk, type ElkWorker } from '../src/layout/elk.ts'
import { placeDiagram } from '../src/layout/engine.ts'
import { textMeasure } from '../src/layout/measure.ts'

const root = process.cwd()
const inter = join(root, 'node_modules/@fontsource-variable/inter/files')
const fonts = [
  ...readdirSync(inter)
    .filter((name) => /^inter-.*-wght-normal\.woff2$/.test(name))
    .map((name) => join(inter, name)),
  join(root, 'src/assets/fonts/noto-sans-arabic-arabic-wght-normal.woff2'),
]
const families = fonts.map((path, index) => {
  if (!GlobalFonts.registerFromPath(path, `Layout ${index}`)) throw new Error(`cannot read the font ${path}`)
  return `Layout ${index}`
})

export const measure = textMeasure(createCanvas(1, 1).getContext('2d'), families, tokens)

// outside a browser, the file of the engine gives a worker that runs in the same thread
const engine: { Worker: new () => ElkWorker } = createRequire(import.meta.url)('elkjs/lib/elk-worker.min.js')
const elk = connectElk(new engine.Worker())

export const benchmarkNames = readdirSync(join(root, 'benchmarks'))
  .filter((name) => /^[sml]\d+-.*\.json$/.test(name))
  .map((name) => name.replace('.json', ''))
  .sort(new Intl.Collator('en', { numeric: true }).compare)

export function readBenchmark(name: string): Diagram {
  return JSON.parse(readFileSync(join(root, `benchmarks/${name}.json`), 'utf8'))
}

export function layoutInNode(diagram: Diagram, revision = 1, previous?: Placed) {
  return placeDiagram(diagram, { revision, elk, measure, tokens, previous })
}

export function check(diagram: Diagram, geometry: Parameters<typeof checkLayout>[1], options: CheckOptions = {}) {
  return checkLayout(diagram, geometry, { measure, ...options })
}
