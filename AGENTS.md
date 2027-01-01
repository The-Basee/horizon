# Horizon

Horizon is a system design builder for developers who are not designers. A person, or their AI agent, says what a system contains and
what talks to what; Horizon finds the icons, places everything, routes the arrows and exports a clean picture. V0 is a desktop app that
works offline: Tauri 2, a Rust core, SQLite, a React interface and a local MCP server. Product: [PRD V0](PRD-V0.md), then
[PRD](PRD.md); V0 wins where they differ. Rules of the product in short: [domain-rules](guides/general/domain-rules.md).

This file is an index. Rules live in [guides/](guides/README.md) and are enforced by checkers, git hooks, CI and editor hooks.
**If two rules conflict, or one is unclear: stop and ask the owner.**

## The five rules of the architecture

1. **One process owns the data.** Only the app opens the database. `horizon-mcp` passes messages.
2. **One way to change a diagram.** The interface and the agent send the same batch of operations to the same Rust function.
3. **One way to draw.** The canvas and the export use the SVG components of `src/scene/`.
4. **The layout is computed, not chosen.** Only pinned positions are user data. An agent never gives a position.
5. **The interface never touches SQL or the file system.** It calls typed commands from `@/ipc`.

Why, and where each piece goes: [architecture](guides/desktop/architecture.md) · [canvas and layout](guides/desktop/canvas-and-layout.md) · [agents and MCP](guides/desktop/agents-and-mcp.md)

## Non-negotiables

1. Stay inside the issue's Scope; nothing from Out of scope. [scope](guides/general/scope-and-issues.md)
2. Read the guides of the layer you touch before editing. [index](guides/README.md)
3. The stack is fixed: no new package or crate without the owner. [principles](guides/general/principles.md)
4. Rules and SQL live in `crates/horizon-core`, which never depends on Tauri; `src-tauri/` stays thin. [architecture](guides/desktop/architecture.md)
5. Create features with `pnpm new:feature` and crates with `pnpm new:crate`; no feature imports another, except `editor`. [features](guides/desktop/feature-modules.md)
6. No `unwrap` and no `unsafe` in Rust that ships; errors are typed. [rust](guides/desktop/rust.md)
7. The app makes no network request. Every new Tauri permission is exact and has its reason in the pull request. [security](guides/desktop/security.md)
8. Never edit protected or generated files, or disable a check to get green. [gates](guides/general/quality-gates.md)
9. `pnpm check` passes before you report done, and the report is honest. [done](guides/general/definition-of-done.md)
10. Branch `feat/<ID>-<slug>`, PR to `develop` with `Refs #<n>`; never commit or push unless asked. [git](guides/general/git-and-commits.md)

## Repo map

| Path | What |
| --- | --- |
| `crates/horizon-core` | the model, the rules, SQLite, kit search, import, export, folder sync. No Tauri |
| `crates/horizon-mcp` | the small program an AI client starts. Uses `horizon-core` for its types only |
| `src-tauri` | package `horizon`: the window, the commands, the tray, the agent socket |
| `src/features` | `home`, `editor`, `kit`, `document`, `export`, `agents` |
| `src/scene`, `src/layout` | the SVG drawing shared with the export; the layout worker |
| `src/ipc` | typed commands; `bindings.ts` is generated from Rust |
| `kit`, `benchmarks`, `e2e` | icon packs and their licences; 20 reference architectures; tests of the real app |
| `guides` | the rules, written once |
| `docs/contract.md` | the diagram, the operations, the errors and `diagram.json`, with examples |
| `docs/mcp.md` | the tools of the MCP server: what an agent sends and reads |
| `docs/install.md` | how a person installs, updates and removes the app, and the warning of each system |
| `docs/security.md` | what can come from outside, what was tried with it, and what is not protected |
| `docs/issues` | the work plan: every issue, its blockers, its GitHub number |

A folder appears with its first file: the issue that needs it creates it.

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | build the kit, then run the app |
| `pnpm check` | the one gate: AI environment, format, lint, architecture, types, tests, build |
| `pnpm test` | Vitest, then `cargo test --workspace` |
| `pnpm bench` | lay out the 20 benchmarks in both directions; fails on a layout defect |
| `node scripts/perf.mjs` | measure a release build against its limits and the saved values ([perf](perf/README.md)) |
| `pnpm new:feature <name>` | create an interface feature |
| `pnpm new:crate lib <name>` | create a Rust library, or a program with `bin` |
| `pnpm kit:build` | build `kit/kit.db` and `kit/preview.html` from `kit/packs/` ([kit](kit/README.md)) |
| `pnpm generate:bindings` | write `src/ipc/bindings.ts` and `docs/diagram.schema.json` after a command or a shared type changes |
| `pnpm dlx shadcn@4.24.1 add <component>` | add a UI primitive |
| `pnpm tauri build --debug` | build the installable app; the content policy only applies there |
| `pnpm installers` | build the installers of this system, with `horizon-mcp` and `kit.db` inside |
| `node scripts/sync-ai.mjs` | copy `.claude/` to the other AI tool folders |

`cargo` must be on the PATH (`. "$HOME/.cargo/env"` after installing Rust with rustup).

## AI tooling

`.claude/` is the source; `.opencode/`, `.cursor/` and `.agents/` are copies (**checked**). Start with the skill `engineering-guides`: it
says which guide and skill each kind of work needs.

- Project skills: `engineering-guides`, `horizon-domain`, `desktop-slice`, `implement-issue`, `new-issue`, `review-issue`, `review-pr`.
- Reviewers: `spec-guardian`, `issue-guardian`, `architecture-guardian`, `rust-guardian`, `ui-guardian`.
- Commands: `/check`, `/implement-issue`, `/review-pr`, `/new-feature`, `/new-crate`.
- MCP: `context7`, for the current documentation of a library.
