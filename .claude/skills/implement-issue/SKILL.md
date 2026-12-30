---
name: implement-issue
description: Implement a Horizon issue end to end - read it, check its blockers, plan, branch, build, test, run the gate, report. Use when asked to implement, build or work on an issue (O0.1, C1.2, L1.1, E2.3, K3.1, A4.1 or #n).
argument-hint: <issue id or number>
---

# Implement an issue

## 1. Read before planning

1. Find the ID in "Where each part is" of [docs/issues/README.md](../../../docs/issues/README.md): it gives the issue and its GitHub number.
   Read the issue (`gh issue view <n>`), which wins if the file differs. **Work on one part.** Given only an issue, take its first part that
   is not ticked and can start. A page has a **Design** section: open the screen it links to.
2. **Needs**: each part it needs must be merged into `develop`. One that is not: stop and tell the owner.
3. Note, for this part, Scope, Out of scope, Acceptance criteria, Edge cases and the PRD references. Nothing outside Scope is built.
4. The letter says the area. Load `engineering-guides` and read its guides.

   | ID | Area | Where |
   | --- | --- | --- |
   | `O` | setup and release | root, `.github/`, `e2e/` |
   | `C` | core | `crates/horizon-core`, `src-tauri/`, `src/ipc/` |
   | `L` | layout | `src/layout/`, `benchmarks/` |
   | `E` | interface | `src/features/`, `src/scene/` |
   | `K` | kit | `kit/`, `src/features/kit/` |
   | `A` | agents | `crates/horizon-mcp`, `src-tauri/`, `src/features/agents/` |
   | `D` | shared look and components | `src/styles.css`, `src/components/`, `docs/design/` |
   | `W` | website | `site/` |

5. Something is unclear, or the issue and a guide disagree: ask before writing code.

## 2. Plan

In the conversation: the files, the rules, and one test for each acceptance criterion. A spike (label `spike`) ends with a decision in
`docs/decisions/`, and its code is removed.

## 3. Branch

`git switch develop && git pull && git switch -c feat/<part>-<slug>`

## 4. Build

From the core to the screen, as in `desktop-slice`. Features come from `pnpm new:feature`, crates from `pnpm new:crate`, primitives from
the shadcn command of `AGENTS.md`. After a command changes: `pnpm generate:bindings`.

## 5. Test

Each acceptance criterion and each edge case of the issue has a test, at the lowest level that can show it. Then try it in the window with
`pnpm dev`, in light and dark, with the keyboard alone.

## 6. Gate

`pnpm check`, then `/check` for the reviewers. Never disable a rule, skip a test or edit a protected file to get green.

## 7. Report

- What was built for each acceptance criterion, and the test that proves it.
- What was not done or not checked, and why.
- What you noticed outside the scope, proposed as a new issue.
- Commit, push and open the pull request only when the owner asks ([git-and-commits](../../../guides/general/git-and-commits.md)).
