# Quality gates

| Gate | When | Runs |
| --- | --- | --- |
| Editor hooks | every edit by an AI tool that supports them | protected files, shell rules, format, lint, architecture |
| `.githooks/pre-commit` | every commit | secret scan, AI environment, architecture |
| `.githooks/commit-msg` | every commit | commit subject, no attribution lines |
| CI (`ci.yml`, `systems.yml`) | every pull request to `develop` and every merge there, on our own Linux server, one job at a time. Only `check` for a change of texts. Never for `main`: it receives what passed on `develop` | the steps of the full check command in parallel jobs, `pnpm bench`, a debug build |
| CI on macOS and Windows (`systems.yml`) | when a person starts it: the minutes are paid | the Rust tests and a debug build |

The full check command is named in `AGENTS.md`. It is the one gate: green locally means green in CI.

## Rules

- A gate that fails is fixed, never bypassed.
- Never disable a lint rule, skip or delete a test, loosen a type, or add an ignore comment to get green.
- Checkers, hooks and lint configuration are protected files. If a rule is wrong, tell the owner; do not edit it.
- Lock files are written by the package manager only.
- Report failures with their output. Never claim a step passed that did not run.
