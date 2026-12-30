// `pnpm kit:import`: writes kit/packs/tech/ from kit/coverage.json and the npm packages it names.
// What a person wrote by hand in pack.json (a dark file, a background, an old key, the terms) is kept.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import * as icons from 'simple-icons'

const require = createRequire(import.meta.url)
const root = new URL('../', import.meta.url)
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const versions = json(new URL('../package.json', root)).devDependencies

const simple = new Map(Object.values(icons).map((icon) => [icon.slug, icon]))
const logos = json(require.resolve('@iconify-json/logos/icons.json'))

// Each gives the picture, where it comes from, its licence and the terms of the owner. Nothing is guessed.
const sources = {
  'simple-icons': (slug) => {
    const icon = simple.get(slug)
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#${icon.hex}" d="${icon.path}"/></svg>\n`,
      source: `npm:simple-icons@${versions['simple-icons']}#${slug}`,
      licence: icon.license?.type ?? 'CC0-1.0',
      terms_url: icon.guidelines,
    }
  },
  logos: (slug) => {
    const { body, left = 0, top = 0, width = logos.width, height = logos.height } = logos.icons[slug]
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${width} ${height}">${body}</svg>\n`,
      source: `npm:@iconify-json/logos@${versions['@iconify-json/logos']}#${slug}`,
      licence: 'CC0-1.0',
    }
  },
}

const folder = new URL('packs/tech/', root)
const packFile = new URL('pack.json', folder)
const pack = json(packFile)
const old = new Map(pack.entries.map((entry) => [entry.key, entry]))
const failed = []
const made = json(new URL('coverage.json', root)).flatMap((wanted) => {
  if (!wanted.source) return []
  const { expect: key, name, category, queries: aliases } = wanted
  const [from, slug] = wanted.source.split(':')
  try {
    const { svg, ...origin } = sources[from](slug)
    writeFileSync(new URL(`${key}.svg`, folder), svg)
    const terms_url = old.get(key)?.terms_url ?? origin.terms_url
    return [{ ...old.get(key), key, name, aliases, category, light: `${key}.svg`, ...origin, terms_url }]
  } catch (error) {
    failed.push(`${key}: ${wanted.source} (${error.message})`)
    return []
  }
})
if (failed.length) {
  console.error(`Not found, nothing changed in pack.json:\n${failed.join('\n')}`)
  process.exit(1)
}
const keys = new Set(made.map(({ key }) => key))
// a key is never removed: old diagrams have it
const entries = [...pack.entries.filter(({ key }) => !keys.has(key)), ...made]
writeFileSync(packFile, `${JSON.stringify({ ...pack, entries }, null, 2)}\n`)
console.log(`${made.length} technologies written`)
