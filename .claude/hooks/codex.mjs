// Codex PreToolUse adapter: hands the command, or each file of a patch, to the same guards Claude Code uses.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const hooks = dirname(fileURLToPath(import.meta.url))
const projectDir = join(hooks, '../..')
const run = (script, tool_input) =>
  spawnSync('node', [join(hooks, script)], {
    input: JSON.stringify({ tool_input }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  })

const deny = (reason) => {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
    }),
  )
  process.exit(0)
}

const raw = JSON.parse(readFileSync(0, 'utf8')).tool_input?.command
const command = Array.isArray(raw) ? raw.join(' ') : raw
if (!command) process.exit(0)

if (command.includes('*** Begin Patch')) {
  for (const [, file] of command.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) {
    const result = run('guard.mjs', { file_path: file.trim() })
    if (result.status === 2) deny(result.stderr.trim())
  }
} else {
  const { stdout } = run('bash-guard.mjs', { command })
  // Codex cannot ask yet, so "ask" blocks too: the owner runs the command themself
  if (stdout) deny(JSON.parse(stdout).hookSpecificOutput.permissionDecisionReason)
}
