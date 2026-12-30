// `pnpm kit:import:interface`: writes kit/packs/interface/ from Lucide, at the version of the icons of the app.
// The npm packages have no categories, so the release itself is read.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('../', import.meta.url)
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const version = json(new URL('../package.json', root)).dependencies['lucide-react']
const folder = new URL('packs/interface/', root)
const packFile = new URL('pack.json', folder)
const pack = json(packFile)

const page =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="var-ink" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'
const words = (slug) => slug.replaceAll('-', ' ')

/** The tags or the categories of an icon. `$extends:file` stands for those of `file`, `$group:plus` for the tags of a group. */
function resolved(release, slug, field) {
  return json(join(release, 'icons', `${slug}.json`))[field].flatMap((value) => {
    const [, kind, name] = value.match(/^\$(extends|group):(.+)$/) ?? []
    if (kind === 'extends') return resolved(release, name, field)
    return kind === 'group' ? json(join(release, 'groups', `${name}.json`)).tags : [value]
  })
}

const release = mkdtempSync(join(tmpdir(), 'lucide-'))
let made
try {
  const address = 'https://github.com/lucide-icons/lucide'
  execFileSync('git', ['-c', 'advice.detachedHead=false', 'clone', '-q', '--depth', '1', '--branch', version, address, release])
  const icons = join(release, 'icons')
  made = readdirSync(icons)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .flatMap((file) => {
      const slug = file.slice(0, -'.json'.length)
      const { aliases = [], deprecated } = json(join(icons, file))
      if (deprecated) return []
      const categories = resolved(release, slug, 'categories')
      const shapes = readFileSync(join(icons, `${slug}.svg`), 'utf8')
        .replace(/^[^>]*>/, '')
        .replace(/\n\s*/g, '')
        .replaceAll('currentColor', 'var-ink')
      writeFileSync(new URL(`${slug}.svg`, folder), `${page}${shapes}\n`)
      const name = words(slug)
      const tags = resolved(release, slug, 'tags')
      const others = [...aliases.map(({ name }) => words(name)), ...tags, ...categories.map(words)]
      return [
        {
          key: `lucide:${slug}`,
          name: name[0].toUpperCase() + name.slice(1),
          aliases: [...new Set(others)],
          category: categories[0],
          light: `${slug}.svg`,
          source: `https://github.com/lucide-icons/lucide/blob/${version}/icons/${slug}.svg`,
          licence: 'ISC',
        },
      ]
    })
  writeFileSync(new URL('LICENSE-lucide.txt', folder), readFileSync(join(release, 'LICENSE')))
} finally {
  rmSync(release, { recursive: true, force: true })
}
const keys = new Set(made.map(({ key }) => key))
// a key is never removed: old diagrams have it
const entries = [...pack.entries.filter(({ key }) => !keys.has(key)), ...made]
writeFileSync(packFile, `${JSON.stringify({ ...pack, entries }, null, 2)}\n`)
console.log(`${made.length} interface icons written`)
