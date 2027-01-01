// Writes THIRD-PARTY.md: what Horizon ships that others wrote, and their licences. With --check, fails when it is out of
// date. It needs the packages of pnpm and of cargo. Run: pnpm licences:update
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const FILE = join(root, 'THIRD-PARTY.md')
/** What the interface ships without importing it as code. */
const NOT_IMPORTED = [
  '@fontsource-variable/geist-mono',
  '@fontsource-variable/inter',
  'elkjs',
  'tailwindcss',
  'tw-animate-css',
]
/** The licence files of a folder. Of two to choose from, MIT: it is the shortest. */
function textIn(folder) {
  const names = readdirSync(folder).filter((name) => /^(licen[cs]e|copying|notice|unlicense)/i.test(name))
  const files = names.filter((name) => !/\.(rs|toml|json)$/i.test(name)).sort()
  const mit = files.filter((name) => /mit/i.test(name))
  return (mit.length > 0 ? mit : files)
    .flatMap((name) => {
      try {
        return [readFileSync(join(folder, name), 'utf8').trim()]
      } catch {
        // some crates have a folder of licences
        return []
      }
    })
    .join('\n\n')
}

async function interfaceParts() {
  const out = mkdtempSync(join(tmpdir(), 'horizon-licences-'))
  try {
    await build({
      root,
      logLevel: 'error',
      build: { outDir: out, emptyOutDir: true, license: { fileName: 'licences.json' } },
    })
    const bundled = JSON.parse(readFileSync(join(out, 'licences.json'), 'utf8'))
    const others = NOT_IMPORTED.map((name) => {
      const folder = join(root, 'node_modules', name)
      const { version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
      return { name, version, identifier: license, text: textIn(folder) }
    })
    return [...bundled, ...others].map(({ name, version, identifier, text }) => ({
      name,
      version,
      licence: identifier,
      link: `https://www.npmjs.com/package/${name}/v/${version}`,
      text: text ?? '',
    }))
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

/** The crates in the two programs, on every system: not those that only build or test them. */
function rustParts() {
  const targets = [...readFileSync(join(root, 'deny.toml'), 'utf8').matchAll(/^ {2}"(\w+-\w+-(?:linux|darwin|windows)\S*)",$/gm)]
  const found = new Map()
  for (const [, target] of targets) {
    const args = ['metadata', '--format-version', '1', '--locked', '--filter-platform', target]
    const { packages, resolve: graph } = JSON.parse(
      execFileSync('cargo', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 28 }),
    )
    const byId = new Map(packages.map((one) => [one.id, one]))
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
    const waiting = packages.filter(({ name, source }) => !source && /^horizon(-mcp)?$/.test(name)).map(({ id }) => id)
    const seen = new Set(waiting)
    while (waiting.length > 0) {
      const id = waiting.pop()
      const one = byId.get(id)
      if (one.source) found.set(id, one)
      for (const { pkg, dep_kinds } of nodes.get(id).deps) {
        if (seen.has(pkg) || dep_kinds.every(({ kind }) => kind !== null)) continue
        // a macro runs in the compiler and is not shipped
        if (byId.get(pkg).targets.some(({ kind }) => kind.includes('proc-macro'))) continue
        seen.add(pkg)
        waiting.push(pkg)
      }
    }
  }
  return [...found.values()].map(({ name, version, license, manifest_path }) => ({
    name,
    version,
    licence: license ?? 'see its text',
    link: `https://crates.io/crates/${name}/${version}`,
    text: textIn(dirname(manifest_path)),
  }))
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1)
const table = (parts) =>
  ['| Name | Version | Licence |', '| --- | --- | --- |']
    .concat(parts.map(({ name, version, licence, link }) => `| [${name}](${link}) | ${version} | ${licence} |`))
    .join('\n')

/** The same text once, with the names of all it is for. */
function texts(parts) {
  const groups = new Map()
  for (const { name, text } of parts) {
    const key = text.replace(/\r/g, '').replace(/[ \t]+$/gm, '')
    if (key) groups.set(key, [...new Set([...(groups.get(key) ?? []), name])])
  }
  return [...groups]
    .map(([text, names]) => `### ${names.join(', ')}\n\n\`\`\`\`text\n${text}\n\`\`\`\``)
    .join('\n\n')
}

const web = (await interfaceParts()).sort(byName)
const rust = rustParts().sort(byName)
const elk = web.find(({ name }) => name === 'elkjs')
const kit = readFileSync(join(root, 'kit/licences.md'), 'utf8').replace(/^#/gm, '##').trim()

const fresh = `<!-- written by scripts/third-party.mjs: run pnpm licences:update -->
# What others wrote

Horizon has the [MIT licence](LICENSE). It ships the work below, which keeps its own.

Names and logos of other companies belong to their owners. Horizon shows them only to name a technology in a diagram. There is no
partnership with any of them, and none of them supports Horizon.

## ELK

The layout is made by [ELK](https://eclipse.dev/elk/), through [elkjs](https://github.com/kieler/elkjs) ${elk.version}, under the
[Eclipse Public License 2.0](https://www.eclipse.org/legal/epl-2.0/). Horizon does not change it, and runs it as a file of its own. Its source
is at [github.com/eclipse/elk](https://github.com/eclipse/elk) and [github.com/kieler/elkjs](https://github.com/kieler/elkjs). libavoid is not
in Horizon.

${kit}

## The interface

${table(web)}

## The Rust side

${table(rust)}

SQLite is in the public domain.

## Texts of the licences

A package that is not below comes without a text of its own. Its licence is in the tables, and its link leads to its authors.

${texts([...web, ...rust])}
`

if (process.argv.includes('--check')) {
  if (readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n') !== fresh) {
    console.error('THIRD-PARTY.md is out of date: run pnpm licences:update')
    process.exit(1)
  }
  console.log(`THIRD-PARTY.md is up to date: ${web.length + rust.length} packages`)
} else {
  writeFileSync(FILE, fresh)
  const bare = [...web, ...rust].filter(({ text }) => !text).map(({ name }) => name)
  console.log(`${web.length} packages and ${rust.length} crates. Without a text of their own: ${bare.join(', ')}`)
}
