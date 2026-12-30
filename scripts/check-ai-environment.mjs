// Fails when the AI environment drifts: tool folders, links, hooks, guides or vendored skills. Run: node scripts/check-ai-environment.mjs
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { sync } from './sync-ai.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const read = (p) => readFileSync(join(root, p), 'utf8')
const has = (p) => existsSync(join(root, p))
const files = (dir) =>
  has(dir)
    ? readdirSync(join(root, dir)).flatMap((name) => {
        const rel = `${dir}/${name}`
        if (name === '.DS_Store' || name === 'node_modules') return []
        return statSync(join(root, rel)).isDirectory() ? files(rel) : [rel]
      })
    : []

/** Same digest stackkit writes into skills-lock.json: every file path and its bytes, in path order. */
export function hashFolder(dir) {
  const hash = createHash('sha256')
  for (const file of files(dir).sort()) hash.update(file.slice(dir.length)).update(readFileSync(join(root, file)))
  return hash.digest('hex')
}

const stack = JSON.parse(read('.claude/stack.json'))

for (const path of sync(root, { check: true })) errors.push(`${path}: differs from .claude/ (run: node scripts/sync-ai.mjs)`)

if (has('CLAUDE.md') && !read('CLAUDE.md').includes('@AGENTS.md')) errors.push('CLAUDE.md must import @AGENTS.md')

const guides = files('guides').filter((f) => f.endsWith('.md'))
const documents = [
  'AGENTS.md',
  ...guides,
  ...files('.claude/agents'),
  ...files('.claude/commands'),
  ...files('.claude/skills').filter((f) => !stack.vendoredSkills.includes(f.split('/')[2])),
].filter((f) => f.endsWith('.md') && has(f))

for (const file of documents) {
  for (const [, link] of read(file).matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)(?:#[^)]*)?\)/g)) {
    if (!existsSync(join(root, dirname(file), link))) errors.push(`${file}: broken link ${link}`)
  }
}

if (has('guides/README.md')) {
  const index = read('guides/README.md')
  for (const guide of guides) {
    const rel = guide.slice('guides/'.length)
    if (rel !== 'README.md' && !index.includes(`(${rel})`)) errors.push(`guides/README.md: does not link ${rel}`)
  }
}

for (const [, guideList] of stack.guideRules) {
  for (const guide of guideList) if (!has(guide)) errors.push(`.claude/stack.json: guide ${guide} does not exist`)
}

for (const file of ['.claude/hooks/bash-guard.mjs', '.claude/hooks/guard.mjs', '.githooks/pre-commit', '.githooks/commit-msg']) {
  if (!has(file)) errors.push(`${file}: missing`)
}

for (const [, script] of read('.claude/settings.json').matchAll(/\$\{CLAUDE_PROJECT_DIR\}\/([^"']+)/g)) {
  if (!has(script)) errors.push(`.claude/settings.json: ${script} does not exist`)
}

if (has('skills-lock.json')) {
  for (const [name, { sha256 }] of Object.entries(JSON.parse(read('skills-lock.json')).skills)) {
    if (hashFolder(`.claude/skills/${name}`) !== sha256) errors.push(`.claude/skills/${name}: differs from skills-lock.json`)
  }
}

if (has('.claude/hooks/bash-guard.mjs')) {
  const test = spawnSync('node', ['.claude/hooks/bash-guard.mjs', '--test', '--quiet'], { cwd: root, encoding: 'utf8' })
  if (test.status !== 0) errors.push(test.stderr.trim())
}

if (errors.length) {
  console.error(`check:ai failed:\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
if (!process.argv.includes('--quiet')) console.log('check:ai passed')
