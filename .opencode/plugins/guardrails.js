// OpenCode plugin: the same guardrails as the Claude Code hooks, run from .claude/hooks.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

export const Guardrails = async ({ directory }) => {
  const run = (script, tool_input) =>
    spawnSync('node', [join(directory, '.claude/hooks', script)], {
      input: JSON.stringify({ tool_input }),
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: directory },
    })
  const edits = ['edit', 'write']

  return {
    'tool.execute.before': async (input, output) => {
      if (input.tool === 'bash') {
        const { stdout } = run('bash-guard.mjs', { command: output.args.command })
        // a plugin cannot ask the user, so "ask" blocks too: the owner runs the command themself
        if (stdout) throw new Error(JSON.parse(stdout).hookSpecificOutput.permissionDecisionReason)
      }
      if (edits.includes(input.tool)) {
        const result = run('guard.mjs', { file_path: output.args.filePath })
        if (result.status === 2) throw new Error(result.stderr)
      }
    },
    'tool.execute.after': async (input) => {
      if (!edits.includes(input.tool)) return
      const result = run('arch-check.mjs', { file_path: input.args.filePath })
      if (result.status === 2) throw new Error(result.stderr)
    },
  }
}
