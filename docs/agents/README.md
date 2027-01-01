# Instructions for AI agents

An agent that is connected to Horizon already has its tools and two prompts, `draw_architecture` and `update_architecture`. These files teach
the same steps to a client, so that it uses Horizon without being told how.

| Client | Copy | To |
| --- | --- | --- |
| Claude Code | [`claude-code/SKILL.md`](claude-code/SKILL.md) | `.claude/skills/horizon/SKILL.md` in your repository, or in your home folder |
| Cursor | [`cursor/horizon.mdc`](cursor/horizon.mdc) | `.cursor/rules/horizon.mdc` in your repository |

Do not edit them here. They are made from [`draw.md` and `update.md`](../../crates/horizon-mcp/src/prompts), which are also the prompts:
`UPDATE_PROMPTS=1 cargo test -p horizon-mcp prompts` writes them again, and the tests fail when they differ.

How well agents do with them: [results](results.md).
