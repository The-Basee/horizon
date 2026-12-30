// Turns the short texts of this folder into the benchmark diagrams. Run: node benchmarks/build/build.mjs
// The form of the texts is explained in benchmarks/README.md.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const KINDS = { '>': undefined, '~>': 'async', '<>': 'two_way', '-': 'relation' }
const HEADER = /^(title|subtitle|direction|about|covers): (.+)$/
const ITEM = /^( *)(group )?([a-z0-9-]+) "([^"]+)"((?: [a-z]+=(?:"[^"]*"|[^\s"]+))*)$/
const LINK = /^([a-z0-9-]+) (>|~>|<>|-) ([a-z0-9-]+)(?:: (.+))?$/
/** Left out of the file, as the app does. */
const DEFAULTS = { color: 'slate', border: 'solid', form: 'card' }
const ALLOWED = {
  group: ['icon', 'color', 'border', 'direction'],
  component: ['subtitle', 'icon', 'form', 'note'],
}

/** A UUIDv5 (RFC 9562) in the URL namespace: the same name always gives the same id. */
function uuid(name) {
  const namespace = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex')
  const bytes = createHash('sha1').update(namespace).update(name).digest().subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

/** The diagram and the header of one text. */
export function parse(file, text) {
  const header = {}
  const groups = []
  const components = []
  const connections = []
  const ids = new Map()
  /** the open groups, the deepest last */
  let open = []

  text.split(/\r?\n/).forEach((line, index) => {
    const fail = (message) => {
      throw new Error(`${file}.txt:${index + 1}: ${message}`)
    }
    if (!line.trim() || line.startsWith('#')) return
    const head = line.match(HEADER)
    if (head) {
      if (header[head[1]]) fail(`"${head[1]}" is written twice`)
      header[head[1]] = head[2]
      return
    }
    const item = line.match(ITEM)
    if (item) {
      const [, indent, isGroup, key, name, rest] = item
      const depth = indent.length / 2
      if (!Number.isInteger(depth) || depth > open.length) fail('wrong indent')
      if (ids.has(key)) fail(`"${key}" exists twice`)
      open = open.slice(0, depth)
      const pairs = [...rest.matchAll(/([a-z]+)=(?:"([^"]*)"|([^\s"]+))/g)].map((m) => [m[1], m[2] ?? m[3]])
      const values = Object.fromEntries(pairs)
      if (Object.keys(values).length < pairs.length) fail('an attribute is written twice')
      const unknown = Object.keys(values).find((k) => !ALLOWED[isGroup ? 'group' : 'component'].includes(k))
      if (unknown) fail(`unknown "${unknown}"`)
      const id = uuid(`${file}/${key}`)
      ids.set(key, id)
      // a group can say LR inside a diagram that is TB, so its direction has no default
      const kept = (key) => (values[key] === DEFAULTS[key] ? undefined : values[key])
      const [color, border, form] = ['color', 'border', 'form'].map(kept)
      const { subtitle, icon, direction, note } = values
      const group = open.at(-1)
      // the order of the keys is the order of the file format; JSON leaves out what is undefined
      if (isGroup) {
        groups.push({ id, name, group, icon, color, border, direction })
        open.push(id)
      } else components.push({ id, name, subtitle, icon, group, form, note })
      return
    }
    const link = line.match(LINK)
    if (!link) fail('not a header, an item or a connection')
    const [, from, sign, to, label] = link
    for (const key of [from, to]) if (!ids.has(key)) fail(`unknown item "${key}"`)
    const pair = `${file}/${from}>${to}`
    const same = connections.filter((c) => c.pair === pair).length
    connections.push({
      pair,
      id: uuid(same ? `${pair}#${same + 1}` : pair),
      from: ids.get(from),
      to: ids.get(to),
      kind: KINDS[sign],
      label,
    })
  })

  for (const key of ['title', 'about']) if (!header[key]) throw new Error(`${file}.txt: no "${key}"`)

  const byId = (a, b) => (a.id < b.id ? -1 : 1)
  const diagram = {
    format: 1,
    title: header.title,
    subtitle: header.subtitle,
    direction: header.direction === 'LR' ? undefined : header.direction,
    groups: groups.length ? groups.sort(byId) : undefined,
    components: components.sort(byId),
    connections: connections.map(({ pair, ...connection }) => connection).sort(byId),
  }
  return { diagram, about: header.about, covers: header.covers?.split(', ') ?? [] }
}

/** Every generated file, by its path in benchmarks/. `readme` is the current README, whose table is replaced. */
export function build(readme) {
  const size = (name) => 'sml'.indexOf(name[0]) * 100 + Number(name.match(/\d+/)[0])
  const names = readdirSync(here)
    .filter((file) => file.endsWith('.txt'))
    .map((file) => file.slice(0, -4))
    .sort((a, b) => size(a) - size(b))
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`
  const files = {}
  const index = {}
  const rows = []
  for (const name of names) {
    const { diagram, about, covers } = parse(name, readFileSync(join(here, `${name}.txt`), 'utf8'))
    const [components, connections] = [diagram.components.length, diagram.connections.length]
    files[`${name}.json`] = json(diagram)
    index[name] = { components, connections, _covers: covers }
    rows.push(
      `| [${name}](${name}.json) | ${components} | ${connections} | ${about} | ${covers.map((c) => `\`${c}\``).join(', ')} |`,
    )
  }
  files['index.json'] = json(index)
  const table = ['| File | Components | Connections | What it is | Covers |', '| --- | --- | --- | --- | --- |', ...rows]
  const [before, , after] = readme.replaceAll('\r\n', '\n').split(/(?<=<!-- table -->\n)([^]*)(?=<!-- \/table -->)/)
  if (after === undefined) throw new Error('README.md: the marks of the table are missing')
  files['README.md'] = `${before}${table.join('\n')}\n${after}`
  return files
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const folder = join(here, '..')
  const files = build(readFileSync(join(folder, 'README.md'), 'utf8'))
  for (const [path, text] of Object.entries(files)) writeFileSync(join(folder, path), text)
  console.log(`${Object.keys(files).length} files written in benchmarks/`)
}
