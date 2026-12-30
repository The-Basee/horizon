# Agents and MCP

```text
AI client ─ stdio, MCP ─► horizon-mcp ─ private local socket ─► the app ─► horizon-core
```

- `horizon-mcp` holds no rule and never opens the database. It checks the shape of a call, passes it on and returns the answer.
- It uses `rmcp`, the official Rust SDK. Its API changed a lot: read the documentation of the version in `Cargo.lock`, not an older example.
- **stdout belongs to the protocol.** Logs go to stderr. One `println!` breaks the client.
- The link is a Unix socket (mode `0600`) or a Windows named pipe, open to the same person only. Never a network port.
- Everything received is untrusted: a limit on its size, then a typed parse, then the rules of the core.

## Tools

- A tool does a whole job in one call. `edit_diagram` takes a batch and applies all of it or nothing.
- No tool takes a position, a size or an arrow path. The palette colour of a group is optional ([domain-rules](../general/domain-rules.md#agents)).
- Descriptions are written for a model that has never seen Horizon: what it does, when to use it, one example.
- An error says what is wrong, where (`index`), and what to try (`suggestions`). It never shows a file path outside the linked folder.
- Answers are compact text. A picture is returned only when asked.
- A tool writes only in the folder linked to the project. No tool deletes a project.

- The texts and the errors of the answers are written in `crates/horizon-core/src/agent/`. The parameters of a call are one type for both
  ends of the link, in `crates/horizon-mcp/src/params.rs`.
- After a change of a tool, of its description or of an operation: `UPDATE_TOOLS=1 cargo test -p horizon-mcp tools` writes
  `src/tools/tools.json`, so that the pull request shows what every agent will read. A test fails when it is out of date.

What each tool takes and answers: [the tools](../../docs/mcp.md). The list for V0 is in [PRD V0 §9](../../PRD-V0.md#9-mcp-server).

## The link and the life of the app

- Both ends of the link are in `crates/horizon-mcp/`. The app answers in `src-tauri/src/agent_socket.rs`: a new method is one more line there.
- `horizon-mcp` starts the app that is beside it with `--background`: no window and no focus.
- Closing the window hides it. Without a window and without an agent, the app stops after 5 minutes (`src-tauri/src/background.rs`).
- A Linux system without the library of the tray has no tray icon. Opening the app again shows the window.
- Why the window is hidden and not closed: [the app in the background](../../docs/decisions/background.md).

Related: [commands-and-ipc](commands-and-ipc.md), [security](security.md). Skill `rust-async-patterns`.
