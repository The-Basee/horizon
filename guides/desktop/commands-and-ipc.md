# Commands and events

The interface talks to Rust through commands. Their TypeScript side is generated, so the two cannot disagree.

```rust
// src-tauri/src/commands.rs
#[tauri::command]
pub fn rename_project(state: State<'_, App>, id: ProjectId, name: String) -> Result<Project, CommandError> {
    Ok(state.store()?.rename(id, &name)?)
}
```

```ts
// src/features/projects/project-name.tsx
import { commands } from '@/ipc'

const project = await commands.renameProject(id, name)
```

## Rules

- A command reads its input, calls the core and returns. The rule is in the core ([architecture](architecture.md)).
- Add it to `collect_commands!` in `src-tauri/src/lib.rs`, to `COMMANDS` in `src-tauri/build.rs` and to
  `src-tauri/capabilities/main.json` (**checked**: the window may call nothing else). Then run
  `pnpm generate:bindings`, and commit the file. A test fails when it is out of date (**checked**). Never edit `src/ipc/bindings.ts`.
- The same command writes `docs/diagram.schema.json` from the types of `horizon_core::model`, also with its test (**checked**).
  What these types and the operations mean is in [the contract](../../docs/contract.md).
- Types that cross derive `Serialize` or `Deserialize`, and `specta::Type`. `src/ipc/index.ts` exports the ones the interface uses.
- `@tauri-apps/*` is imported in `src/ipc/` only (**checked**).
- 64-bit integers do not fit in a JavaScript number: send an id as text, and a count as `u32`.

## Errors

A command that can fail returns one error type with a stable `code` the interface can test and a `message` a person can read.
The promise is rejected with it. Never send a file path, SQL or a debug print to the interface.

## Which one to use

| Need | Use |
| --- | --- |
| Ask and get an answer | a command |
| Tell the interface something changed | an event of `tauri_specta`, carrying what changed, not the data |
| Progress of one long call | `tauri::ipc::Channel` as an argument |

- Work longer than a few milliseconds runs in an `async` command with `tauri::async_runtime::spawn_blocking`, or the window freezes.
- Listen in one place and stop listening on cleanup.

Skill `tauri-v2`. Where it calls `invoke` by hand, this guide wins.
