// Single list of what an AI session may not write, read or run in this repo. Used by guard.mjs (Edit/Write) and
// bash-guard.mjs (Bash). Rules every project shares live here; the stack's own rules are data in .claude/stack.json.
import { stack } from './paths.mjs'

const rules = (list = []) => list.map(([pattern, reason]) => [new RegExp(pattern), reason])

/** Third-party skills copied verbatim and pinned in skills-lock.json. */
export const VENDORED_SKILLS = stack.vendoredSkills

/** Paths (relative, posix) an AI session never writes. [pattern, reason] */
export const PROTECTED = [
  [/(^|\/)(pnpm-lock\.yaml|composer\.lock|Cargo\.lock)$/, 'Lock files are written by the package manager, never by hand.'],
  [
    /(^|\/)\.env(\.(?!example$)[^/]+)?$/,
    'Never write .env files from an AI session (secrets). Edit .env.example and tell the user what to set.',
  ],
  [
    /^\.claude\/(hooks\/|stack\.json$|settings(\.local)?\.json$)|^\.githooks\/|^\.mcp\.json$|^opencode\.jsonc?$|^\.opencode\/plugins\/|^\.codex\/(hooks\.json|config\.toml)$/,
    'The AI guardrails are protected. If one is wrong, tell the user instead of editing it.',
  ],
  [
    /(^|\/)scripts\/(check|sync)-[^/]+\.mjs$/,
    'Checkers are guardrails. If a rule is wrong, tell the user instead of editing it.',
  ],
  [
    /(^|\/)(\.oxlintrc\.json|\.prettierrc[^/]*|eslint\.config\.[cm]?js|pint\.json|phpstan\.neon)$/,
    'Lint and format config are guardrails. Never disable a rule to get green; tell the user.',
  ],
  ...(VENDORED_SKILLS.length
    ? [
        [
          new RegExp(`^\\.(claude|opencode|cursor|agents)\\/skills\\/(${VENDORED_SKILLS.join('|')})\\/`),
          'Vendored third-party skill. Update it from its pinned source, never by hand (guides/general/ai-workflow.md).',
        ],
      ]
    : []),
  [/^skills-lock\.json$/, 'Pins the vendored skills (guides/general/ai-workflow.md).'],
  ...rules(stack.protected),
]

/** Edit/Write only (deleting them from the shell is fine): installed or generated trees. */
export const EDIT_ONLY = [[/(^|\/)(node_modules|vendor)\//, 'Installed by the package manager. Never edit it.']]

/** Files whose content is secret: never read, printed, copied or sourced. */
export const SECRET = /(^|\/)\.env(\.(?!example$)[^/]+)?$/

/** Branches nobody pushes to directly. */
export const PROTECTED_BRANCHES = ['main', 'develop', 'staging', 'prod']

/** Shell commands that break a rule. Matched per command segment, quoted text removed. [pattern, reason] */
export const DENY = [
  [/(^|\s)--no-verify\b/, 'Never bypass the git hooks.'],
  [
    /\b(oxlint|eslint)\b.*\s--(disable|allow|no-inline-config)\b/,
    'Never disable a lint rule to get green (guides/general/quality-gates.md).',
  ],
  ...rules(stack.deny),
]

/** Shell commands that need the owner's yes every time. [pattern, reason] */
export const ASK = [
  [
    /^(pnpm|npm|yarn|bun)\s+((-C|--dir|--filter|-F|-w|--workspace-root|-D|--save-dev)(\s+[^-\s]\S*)?\s+)*(add|remove|rm|uninstall|update|up|upgrade|install\s+[^-\s])/,
    'Changes dependencies. The stack is fixed: nothing new without the owner (guides/general/principles.md).',
  ],
  [
    /\bcomposer\s+(require|remove|update)\b/,
    'Changes dependencies. The stack is fixed: nothing new without the owner (guides/general/principles.md).',
  ],
  [
    /^cargo\s+(\+\S+\s+)?(add|remove|rm|update|install)\b/,
    'Changes dependencies. The stack is fixed: nothing new without the owner (guides/general/principles.md).',
  ],
  [/\b(dropdb|DROP\s+DATABASE|db:reset|migrate:fresh|migrate:reset|db:wipe)\b/i, 'Drops or resets a database.'],
  [/^docker\s+compose\s+down\b.*\s(-v|--volumes)\b/, 'Deletes the database volumes. Owner must confirm.'],
  [/(^|\s)--force\b/, '--force overrides a safety check. Owner must confirm.'],
  [
    /\bskills(@\S+)?\s+(add|a|update|upgrade|remove|install|i|sync)\b/,
    'Changes the vendored skills (third-party instructions for every AI session). Owner must confirm.',
  ],
  ...rules(stack.ask),
]

/** Self-test cases for bash-guard.mjs: [command, expected decision, current branch?] */
export const CASES = [
  ['pnpm check', null],
  ['pnpm install', null],
  ['pnpm add left-pad', 'ask'],
  ['composer require some/package', 'ask'],
  ['cargo add left-pad', 'ask'],
  ['cargo test --workspace', null],
  ['docker compose down -v', 'ask'],
  ['docker compose up -d', null],
  ['echo x > pnpm-lock.yaml', 'deny'],
  ['cat .env.example', null],
  ['echo {} > opencode.json', 'deny'],
  ['echo {} > .claude/stack.json', 'deny'],
  ['echo {} > skills-lock.json', 'deny'],
]
