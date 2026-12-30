# AI environment

`guides/` is the only place rules are written. `AGENTS.md` indexes them and `CLAUDE.md` imports it.

```
.claude/        source of agents, commands, skills, hooks and settings
.opencode/ …    copies for the other tools, written by scripts/sync-ai.mjs
guides/         the rules
AGENTS.md       the index every tool reads
skills-lock.json  pins the third-party skills
```

## What runs by itself

| When | Hook | Does |
| --- | --- | --- |
| session start | context | reminds where the rules are |
| before a shell command | `bash-guard.mjs` | refuses bypasses and secret files, asks before dependency and database changes |
| before an edit | `guard.mjs` | refuses protected and generated files |
| before a read or edit | `guide-context.mjs` | names the guides that govern the file |
| after an edit | `arch-check.mjs` | formats, lints and checks the architecture |

## What to call

| Name | For |
| --- | --- |
| skill `implement-issue` | build an issue end to end |
| skill `new-issue` | write an issue in the template |
| skill `review-issue`, `review-pr` | check an issue or a pull request |
| skill `engineering-guides` | which guide and skill to read |
| skill `horizon-domain` | the product rules in short |
| MCP `context7` | the current documentation of a library |
| command `/check` | the full gate and the reviewers |
| agents in `.claude/agents/` | scope, architecture and layer reviewers |

## Rules

- Change agents, commands and skills in `.claude/`, then run `node scripts/sync-ai.mjs`.
  `node scripts/check-ai-environment.mjs` fails when the copies differ or a guide link breaks.
- `.claude/stack.json` (guide map, protected paths, per-app commands) and the hooks are protected: the owner changes them.
- Vendored skills are third-party text pinned in `skills-lock.json`. Never edit them by hand. The guides win where they differ.
- Hooks run in Claude Code, OpenCode and Codex. Codex asks the owner to trust project hooks first. Cursor gets no hooks: git hooks
  and CI cover it. Cursor agent and command folders are not confirmed by Cursor's documentation.
