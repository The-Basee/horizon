# Quality gates

| Gate | When | Runs |
| --- | --- | --- |
| Editor hooks | every edit by an AI tool that supports them | protected files, shell rules, format, lint, architecture |
| `.githooks/pre-commit` | every commit | secret scan, AI environment, architecture |
| `.githooks/commit-msg` | every commit | commit subject, no attribution lines |
| CI (`.github/workflows/ci.yml`) | every push and pull request | the full check command |

The full check command is named in `AGENTS.md`. It is the one gate: green locally means green in CI.

## Rules

- A gate that fails is fixed, never bypassed.
- Never disable a lint rule, skip or delete a test, loosen a type, or add an ignore comment to get green.
- Checkers, hooks and lint configuration are protected files. If a rule is wrong, tell the owner; do not edit it.
- Lock files are written by the package manager only.
- Report failures with their output. Never claim a step passed that did not run.
