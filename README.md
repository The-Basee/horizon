<p align="center">
  <img src="docs/assets/banner.svg" alt="Horizon: system design, drawn for you" width="100%">
</p>

<p align="center">
  <a href="PRD-V0.md"><strong>PRD V0</strong></a>
  ·
  <a href="PRD.md">Full product PRD</a>
  ·
  <a href="docs/issues/README.md">Work plan</a>
  ·
  <a href="https://github.com/The-Basee/horizon/issues">Issues</a>
</p>

---

**Horizon** is a system design builder for developers who are not designers. You, or your AI agent, say what the system contains and what talks to what. Horizon finds the icons, places everything, routes the arrows and exports a clean picture.

> **Status:** in development. The first version, V0, is a desktop app. There is nothing to install yet.

## Made by The Base, for The Base

Horizon is The Base's own tool. We build it for the system designs we need in our **hackathons**, our **projects** and our **daily work**, so that we stop losing time on diagrams. It is developed as an open-source project, so that other teams can use it too.

## The problem

In a hackathon, the jury expects a system design diagram. The team has to produce it in the last hours, when time is shortest. The same happens later, when a project needs documentation.

**The bottleneck is not knowing the architecture. It is drawing it.**

| Today | What slows us down |
|---|---|
| **Excalidraw** | Every box, arrow and alignment is done by hand |
| **Figma** | Made for designers. Developers lose time on design decisions they do not want to make |
| **Any small change** | Adding one service means moving the boxes and drawing the arrows again |
| **Icons** | Each logo is searched on the web, downloaded, resized and recoloured |

## The solution

You describe. Horizon draws.

- **Automatic layout.** Components, groups, arrows and labels are placed for you, without overlaps. What you move by hand stays where you put it.
- **A complete kit.** Technologies, clouds, generic components and illustrations, found by typing their name. You can also import your own icons, without a limit.
- **Made for AI agents.** A local MCP server lets Claude Code, Cursor and other clients build and edit the diagram. The agent never has to guess a position.
- **`arch.md` beside the diagram.** The explanation and the picture stay together, in your repository.
- **Ready to present.** Export to PNG, SVG or PDF, or copy the image straight into your slides.
- **Local and free.** It works offline, with no account.

## How it works

```mermaid
flowchart LR
  dev([Developer]) --> ui[Interface: React]
  agent([AI agent]) -->|MCP| mcp[horizon-mcp]
  mcp --> core[Core: Rust]
  ui <--> core
  core --> db[(SQLite)]
  core --> folder[Your repository: arch.md, SVG, JSON]
```

**Tech stack:** Tauri 2, Rust, SQLite, React, TypeScript, React Flow, ELK and libavoid. The reasons for each choice are in [PRD V0, section 6](PRD-V0.md#6-tech-stack).

## Roadmap

| Release | What it brings |
|---|---|
| **V0** | Desktop app: editor, automatic layout, kit, import, `arch.md`, export, local MCP server |
| **Release 1** | Self-hosting: use Horizon in the browser, on a local network or a server |
| **Release 2** | Real-time collaboration, accounts and roles, comments, version history |
| **Later** | Schema builder with migration and seeding scripts, mobile |

## Run it

You need [Node.js](https://nodejs.org) 24 or newer, [pnpm](https://pnpm.io) 12, [Rust](https://rustup.rs) through rustup, and the
[system packages of Tauri](https://tauri.app/start/prerequisites/). The right Rust version installs itself on the first build.

```bash
git clone https://github.com/The-Basee/horizon.git
cd horizon
pnpm install
pnpm dev
```

The first start compiles the Rust side and takes a few minutes. The next ones take seconds.

| Command | Does |
|---|---|
| `pnpm check` | Everything a pull request needs: format, lint, architecture, types, tests, build |
| `pnpm test` | The tests of the interface and of the Rust crates |
| `pnpm tauri build --debug` | The installable app, with debug information |

`cargo: command not found`? Open a new terminal, or run `. "$HOME/.cargo/env"`. "Port 1420 is already in use"? Another copy of Horizon is running.

## Working on Horizon

1. Read [PRD V0](PRD-V0.md).
2. Pick an [issue](https://github.com/The-Basee/horizon/issues) that can start. The [work plan](docs/issues/README.md) shows the order, and the pages of the design.
3. An issue is made of parts. One part is one branch and one pull request. It is finished when the [definition of done](docs/definition-of-done.md) is met.
4. The rules of the code are in [`AGENTS.md`](AGENTS.md) and [`guides/`](guides/README.md), for people and for AI agents. Claude Code, OpenCode, Cursor and Codex read them on their own.

## Licence

[MIT](LICENSE). The icons and the libraries we ship keep their own licences.
