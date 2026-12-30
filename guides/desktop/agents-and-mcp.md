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

The list of tools is in [PRD V0 §9](../../PRD-V0.md#9-mcp-server). The app in the background is not proven yet: **A0.1 decides how it works.**

Related: [commands-and-ipc](commands-and-ipc.md), [security](security.md). Skill `rust-async-patterns`.
