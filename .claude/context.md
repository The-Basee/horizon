# Horizon: read before coding

Desktop app that draws system design diagrams from a description. Tauri 2: `crates/horizon-core` (rules, SQLite), `crates/horizon-mcp`
(AI clients), `src-tauri` (window, commands), `src` (React). Start at `AGENTS.md`. Rules live in `guides/`; checkers and hooks enforce them.

- One part of an issue at a time, inside its Scope (`docs/issues/README.md`). What it needs must be merged. Unclear: stop and ask.
- One batch of operations changes a diagram, for the person and the agent alike. Nobody gives coordinates, except a pin by hand.
- The interface calls `@/ipc` only: no SQL, no files, no network.
- The stack is fixed: nothing new in `package.json` or a `Cargo.toml` without asking. Use the generators.
- The look is the Figma design, linked in each page issue. Not decided yet, so do not guess: a light theme (D0.1), the layout engine (L0.3), the app in the background (A0.1).
- Before finishing: `pnpm check`, then an honest report. Never commit or push unless asked; no attribution lines.
