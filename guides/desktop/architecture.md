# Desktop architecture

One app in three layers. Each layer knows the one below it, never the one above.

```text
crates/horizon-core/   rules, data, SQLite        no Tauri, no window
crates/horizon-mcp/    the program an AI client starts   passes messages only
src-tauri/              the window and the commands  thin
src/                    the interface               React
```

| Code | Place |
| --- | --- |
| A rule, a calculation, a validation | `crates/horizon-core` |
| SQL, files, migrations | `crates/horizon-core` |
| Something Tauri offers (window, menu, dialog, tray) | `src-tauri/` |
| Watching the linked folders | `src-tauri/src/folders.rs`; what to read, write or ask is in `horizon-core/src/sync/` |
| Passing a call from the interface to the core | `src-tauri/src/commands.rs` |
| What the person sees | `src/features/<name>/` |
| A piece two features need | `src/components/`, `src/lib/` or its own folder in `src/` |
| Calling a command | `src/ipc/` |
| Drawing a diagram | `src/scene/` ([canvas-and-layout](canvas-and-layout.md)) |
| Placing it | `src/layout/`, in a worker |
| Checking the icons and building `kit.db` | `kit/build/`, a program that is not shipped ([kit](../../kit/README.md)) |
| Something for AI agents | `crates/horizon-mcp` for the protocol, `horizon-core` for the rule ([agents-and-mcp](agents-and-mcp.md)) |

## Rules

- `crates/` never depend on Tauri (**checked**), so every rule is tested without a window and other programs can reuse it.
- `src-tauri/` holds no rule and no SQL (**checked**: it cannot depend on `rusqlite`). A command longer than about ten lines
  has a rule in it: move the rule down.
- One process owns the data: the app. `horizon-mcp` asks it through a local socket and never opens the database.
- One way to change a diagram: a batch of operations, handled by one function of the core, for the person and the agent alike.
- The interface has no network and no browser storage (**checked**). It calls commands.
- Dependencies between crates go through `[workspace.dependencies]` of the root `Cargo.toml`, with one version each.
- Create a crate with `pnpm new:crate <lib|bin> <name>`, and only when a second program needs the code or the build needs the
  border. A module is enough otherwise. The one exception is `kit-build` in `kit/build/`: a build tool that no other crate may use.

## Adding something, from the bottom up

1. The rule and its test in `horizon-core`.
2. The command in `src-tauri/src/commands.rs`, added to `collect_commands!`.
3. `pnpm generate:bindings`.
4. The feature that calls it from `@/ipc`.

Related: [commands-and-ipc](commands-and-ipc.md), [feature-modules](feature-modules.md).
