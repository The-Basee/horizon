// Path helpers shared by the hooks.
// 1. repoPath: compare what the filesystem will really touch. realpath resolves symlinks and, on case-insensitive disks
//    (macOS), the on-disk case, so `.CLAUDE/x` or a link to `.githooks/` cannot dodge a protected-path pattern.
// 2. guidesFor: which guides govern a path. The rules are data, in .claude/stack.json.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, relative, resolve } from 'node:path'

const real = (p) => {
  if (existsSync(p)) return realpathSync.native(p)
  const parent = dirname(p)
  return parent === p ? p : resolve(real(parent), basename(p))
}

/** Repo-relative posix path of `file` as the filesystem resolves it; an absolute path when it leaves the repo. */
export function repoPath(projectDir, file) {
  const root = real(resolve(projectDir))
  const target = real(resolve(projectDir, file.replace(/^~(?=\/)/, process.env.HOME ?? '~')))
  const rel = relative(root, target).split('\\').join('/')
  return rel.startsWith('..') ? target : rel
}

export const stack = JSON.parse(readFileSync(new URL('../stack.json', import.meta.url), 'utf8'))

/** First match wins: specific folders first, then the per-app catch-all. [pattern, guides] */
export const GUIDE_RULES = stack.guideRules.map(([pattern, guides]) => [new RegExp(pattern), guides])

/** Guides governing a repo-relative path, or [] when none. */
export const guidesFor = (rel) => GUIDE_RULES.find(([p]) => p.test(rel))?.[1] ?? []
