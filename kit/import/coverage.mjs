// `pnpm kit:coverage`: which of the 200 technologies of kit/coverage.json are in the kit.
import { readFileSync } from 'node:fs'

const read = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))
const wanted = read('coverage.json')
const keys = new Set(read('packs/tech/pack.json').entries.map(({ key }) => key))

const names = (entries) => entries.map(({ name }) => name).join(', ') || 'none'
const missing = wanted.filter(({ expect }) => !keys.has(expect))
const found = wanted.length - missing.length
console.log(`${found} of ${wanted.length} found: ${((found / wanted.length) * 100).toFixed(1)} %`)
console.log(`Not allowed by their owner, see kit/licences.md: ${names(missing.filter((e) => !e.source))}`)
console.log(`To add: ${names(missing.filter((e) => e.source))}`)
