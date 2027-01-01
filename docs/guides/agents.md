# Draw with an AI agent

Open **Connect an AI agent** in the sidebar. It shows what to copy for Claude Code, Cursor and other clients, with the right path for your
computer. Start the client again after that, then ask it:

> Draw the architecture of this project with Horizon.

Each change appears in the open app, and you can take back the work of the agent in one step. Horizon does not need to be open: the agent
starts it.

- **The agent never chooses a position.** It says what the system contains. Horizon draws.
- **Nothing leaves your computer through Horizon.** The link is a private local socket. What your AI client sends to its own model is between you
  and that client.
- **It cannot delete a project,** and writes files only in the folder you linked.

To teach the steps to Claude Code or Cursor once, copy [our skill or our rule](../agents/README.md). Every tool: [the list](../mcp.md).

## When it does not work

| The client says | Do |
| --- | --- |
| The program is missing | Open Horizon once, then copy the text of the page again |
| Horizon was updated | Start the AI client again |
| The project is not known | Ask the agent to open it by its name |
