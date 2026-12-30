// PostToolUse (Edit/Write): format and lint the edited file, run that app's architecture checker, and check the AI
// environment for guide and AI files. Violations go back to the model. Per-app commands: .claude/stack.json.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { repoPath, stack } from './paths.mjs'

const input = JSON.parse(readFileSync(0, 'utf8'))
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const raw = input.tool_input?.file_path
if (!raw) process.exit(0)
const rel = repoPath(projectDir, raw)

const failures = []
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, encoding: 'utf8' })

const app = stack.apps.find((a) => a.dir === '.' || rel.startsWith(`${a.dir}/`))
if (app && existsSync(join(projectDir, rel))) {
  const appDir = join(projectDir, app.dir)
  const file = app.dir === '.' ? rel : rel.slice(app.dir.length + 1)
  for (const { match, argv } of app.onEdit ?? []) {
    const [bin, ...args] = argv
    // a bare name comes from PATH; a path is a binary of the app, and one not installed yet is not a failure
    const local = bin.includes('/')
    if (!new RegExp(match).test(file) || (local && !existsSync(join(appDir, bin)))) continue
    const r = run(
      local ? join(appDir, bin) : bin,
      args.map((a) => (a === '{file}' ? file : a)),
      appDir,
    )
    // a formatter that is not on this machine is not a failure of the edit
    if (r.error?.code === 'ENOENT') continue
    if (r.status !== 0) failures.push(`${bin} on ${rel}:\n${r.stdout || r.stderr}`)
  }
  const checker = join(appDir, 'scripts/check-architecture.mjs')
  if (existsSync(checker)) {
    const r = run('node', [checker, '--quiet'], appDir)
    if (r.status !== 0) failures.push(r.stderr || r.stdout)
  }
}
if (/^(guides|\.claude)\/|(^|\/)(AGENTS|CLAUDE)\.md$/.test(rel)) {
  const r = run('node', [join(projectDir, 'scripts/check-ai-environment.mjs'), '--quiet'], projectDir)
  if (r.status !== 0) failures.push(r.stderr || r.stdout)
}
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(2)
}
