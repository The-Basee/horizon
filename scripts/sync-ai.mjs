// `.claude/` is the source of every AI tool folder. This writes the others from it (`--check` only compares).
// Run: node scripts/sync-ai.mjs [--check]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = (p) => readFileSync(p)
const list = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== '.DS_Store')
        .map((e) => join(e.parentPath, e.name).slice(dir.length + 1))
    : []

/** Front matter as flat `key: value` lines, plus the body. */
export function parseMarkdown(text) {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!match) return { meta: {}, body: text }
  const meta = Object.fromEntries(
    match[1]
      .split('\n')
      .map((line) => /^([\w-]+):\s*(.*)$/.exec(line))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  )
  return { meta, body: match[2] }
}

const opencodeAgent = (text) => {
  const { meta, body } = parseMarkdown(text)
  return `---\ndescription: ${meta.description}\nmode: subagent\ntools:\n  write: false\n  edit: false\n---\n${body}`
}

const codexAgent = (text) => {
  const { meta, body } = parseMarkdown(text)
  return [
    `name = ${JSON.stringify(meta.name)}`,
    `description = ${JSON.stringify(meta.description)}`,
    `developer_instructions = ${JSON.stringify(body.trim())}`,
    '',
  ].join('\n')
}

/** Every file the chosen tools derive from `.claude/`: path -> content. */
export function derived(root, tools) {
  const out = new Map()
  const source = (folder) => list(join(root, '.claude', folder)).map((f) => [f, join(root, '.claude', folder, f)])
  const copy = (folder, target) => {
    for (const [file, path] of source(folder)) out.set(`${target}/${file}`, read(path))
  }
  const convert = (folder, target, fn, rename = (f) => f) => {
    for (const [file, path] of source(folder)) out.set(`${target}/${rename(file)}`, fn(read(path).toString()))
  }
  if (tools.includes('opencode')) {
    convert('agents', '.opencode/agents', opencodeAgent)
    copy('commands', '.opencode/commands')
    copy('skills', '.opencode/skills')
  }
  if (tools.includes('cursor')) {
    copy('agents', '.cursor/agents')
    copy('commands', '.cursor/commands')
    copy('skills', '.cursor/skills')
    out.set(
      '.cursor/rules/agents.mdc',
      '---\ndescription: Project rules\nalwaysApply: true\n---\n\nRead `AGENTS.md` and the guide in `guides/` for the layer you touch, before editing.\n',
    )
  }
  if (tools.includes('codex')) {
    copy('skills', '.agents/skills')
    convert('agents', '.codex/agents', codexAgent, (f) => f.replace(/\.md$/, '.toml'))
  }
  return out
}

export function sync(root, { check = false, keep = new Set() } = {}) {
  const { tools } = JSON.parse(read(join(root, '.claude/stack.json')))
  const stale = []
  for (const [path, content] of derived(root, tools)) {
    if (keep.has(path)) continue
    const target = join(root, path)
    if (existsSync(target) && read(target).equals(Buffer.from(content))) continue
    stale.push(path)
    if (!check) {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, content)
    }
  }
  return stale
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const check = process.argv.includes('--check')
  const stale = sync(root, { check })
  if (check && stale.length) {
    console.error(`Out of sync with .claude/ (run: node scripts/sync-ai.mjs):\n- ${stale.join('\n- ')}`)
    process.exit(1)
  }
}
