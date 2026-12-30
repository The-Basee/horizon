---
name: desktop-slice
description: How to add one behaviour to this Tauri app from the Rust core to the screen - rule, command, generated bindings, feature, tests. Use when a change touches more than one of crates/, src-tauri/ and src/.
---

# From the core to the screen

Work from the bottom up. Each step passes its own test before the next.

1. **Rule** in `crates/horizon-core`, with a typed error and a test at each limit. [rust](../../../guides/desktop/rust.md)
2. **Data**, if it is stored: a new numbered migration. [database](../../../guides/desktop/database.md)
3. **Command** in `src-tauri/src/commands.rs`: input, one call to the core, answer. Add it to `collect_commands!`.
   [commands](../../../guides/desktop/commands-and-ipc.md)
4. **Bindings**: `pnpm generate:bindings`, then export the new types from `src/ipc/index.ts`.
5. **Feature** in `src/features/<name>`, tested with `mockIPC`. [features](../../../guides/desktop/feature-modules.md)
6. `pnpm check`, then `pnpm dev` and try it in the window.

A change of the diagram is not a new command: it is an operation of the batch, so an agent can do it too.

If step 3 needs an `if` about the product, that `if` belongs to step 1.
