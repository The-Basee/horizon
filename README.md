<p align="center">
  <img src="docs/assets/banner.webp" alt="Horizon. Describe a system. See it drawn. Free and offline, for macOS, Windows and Linux." width="100%">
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

<p align="center">
  <img src="docs/assets/how-it-works.webp" alt="Seven short lines such as 'api > postgres: SQL' become a diagram with groups, icons and labelled arrows" width="100%">
</p>

- **Automatic layout.** Components, groups, arrows and labels are placed for you, without overlaps. What you move by hand stays where you put it.
- **A complete kit.** Technologies, clouds, generic components and illustrations, found by typing their name. You can also import your own icons, without a limit.
- **Made for AI agents.** A local MCP server lets Claude Code, Cursor and other clients build and edit the diagram. The agent never has to guess a position.
- **`arch.md` beside the diagram.** The explanation and the picture stay together, in your repository.
- **Ready to present.** Export to PNG, SVG or PDF, or copy the image straight into your slides.
- **Local and free.** It works offline, with no account.

<p align="center">
  <img src="docs/assets/feature-agents.webp" alt="Works with your AI agent: Claude Code, Cursor or any MCP client can draw for you" width="49%">
  <img src="docs/assets/feature-code.webp" alt="Lives beside your code: commit the diagram and its document with your changes" width="49%">
  <img src="docs/assets/feature-offline.webp" alt="Works offline: no account, your projects stay on your computer" width="49%">
  <img src="docs/assets/feature-icons.webp" alt="Icons included: databases, queues, frameworks and clouds" width="49%">
</p>

## A look at the app

An AI agent draws Horizon's own architecture, in the real app:

<p align="center">
  <img src="docs/assets/agent-draws.webp" alt="An AI agent adds components, groups and arrows to a diagram, and Horizon places them as they arrive" width="100%">
</p>

The next pictures are the design that the app follows.

<p align="center">
  <img src="docs/assets/screenshot-editor.webp" alt="The editor: the document on the left and the diagram on the right" width="100%">
</p>

<p align="center">
  <img src="docs/assets/screenshot-home.webp" alt="Home: the latest project, what changed in it, and the recent projects" width="49%">
  <img src="docs/assets/screenshot-agents.webp" alt="An AI agent draws, and each change can be undone" width="49%">
  <img src="docs/assets/screenshot-document.webp" alt="The arch.md document beside the diagram" width="49%">
  <img src="docs/assets/screenshot-kit.webp" alt="The kit: icons for databases, messages, languages and frameworks" width="49%">
</p>

<p align="center">
  <img src="docs/assets/screenshot-export.webp" alt="Export: PNG, SVG or PDF, with a size and a background, or copied as an image" width="100%">
</p>

## Your first diagram

1. Choose **New project**, type its name, press `Enter`.
2. Press `A` and type `React`, `Enter`. Again for `Go` and for `PostgreSQL`.
3. Press `R` and drag from one to the next. Type what passes, such as `SQL`.
4. Press `Ctrl+Shift+C`: the picture is copied.
5. Paste it in your slides.

Guides: [first diagram](docs/guides/first-diagram.md) · [the kit and your own icons](docs/guides/kit.md) · [AI agents](docs/guides/agents.md) ·
[a diagram beside your code](docs/guides/linked-folder.md) · [add an icon to the kit](docs/guides/add-icons.md)

## Connect an AI agent

Open **Connect an AI agent** in the app and copy the line for your client. Then ask it: "Draw the architecture of this project with Horizon."
[The guide](docs/guides/agents.md) also has a skill for Claude Code and a rule for Cursor.

## What works, and what does not yet

| Works | Not yet |
|---|---|
| Diagrams by hand, by text or by an AI agent, with automatic layout | A light theme |
| 2,400 icons, and yours | AWS, Azure and Google Cloud icons without a download of your own: their terms do not allow it |
| `arch.md` and the diagram in your repository | Several people in one diagram at the same time |
| PNG, SVG, PDF and copy as image | Signed installers, and updates by themselves |
| Import from Mermaid | Export to Mermaid files: it is copied as text |

## How it is built

<p align="center">
  <img src="docs/assets/how-it-is-built.png" alt="The developer draws in the interface, and an AI agent goes through horizon-mcp. Both reach the core, which writes the projects in SQLite, and arch.md and the SVG in your repository" width="100%">
</p>

An agent drew it with Horizon: `pnpm readme:film` makes it again, with the animation above.

**Tech stack:** Tauri 2, Rust, SQLite, React, TypeScript, React Flow and ELK. The reasons for each choice are in [PRD V0, section 6](PRD-V0.md#6-tech-stack).

## Download

<p align="center">
  <img src="docs/assets/icon.png" alt="The Horizon app icon" width="96">
</p>

<p align="center">
  <a href="https://github.com/The-Basee/horizon/releases"><img src="docs/assets/download-macos.svg" alt="Download for macOS" width="192"></a>
  <a href="https://github.com/The-Basee/horizon/releases"><img src="docs/assets/download-windows.svg" alt="Download for Windows" width="192"></a>
  <a href="https://github.com/The-Basee/horizon/releases"><img src="docs/assets/download-linux.svg" alt="Download for Linux" width="192"></a>
</p>

V0 is not released yet. Its installers will appear on the [releases page](https://github.com/The-Basee/horizon/releases), and [install Horizon](docs/install.md) explains the warning that each system shows. Until then, run Horizon from the source.

## Run it from the source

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
| `pnpm tauri build --debug` | The app with debug information, without the program for AI agents |
| `pnpm installers` | The installers for this system, in `target/release/bundle/`. It needs `pnpm kit:build` first |

CI runs the same steps on Linux for each pull request, and `pnpm bench`. Its jobs, to run one of them alone:

| Job | Commands |
|---|---|
| `check` | `pnpm check:ai`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck` |
| `web-tests` | `pnpm vitest run`, `pnpm bench`, `pnpm build`, `pnpm build:site` |
| `dependencies` | `pnpm audit --audit-level high`, `cargo audit`, `cargo deny check` |
| `rust-tests` | `cargo test --workspace --locked` |
| `build` | `pnpm tauri build --debug --no-bundle` |

Linux jobs run on our own server, as many at a time as it has runners. The last two also run on macOS and Windows when a person starts them: `gh workflow run systems.yml --ref <branch>`. Those minutes are paid.

To release a version, change `version` in `Cargo.toml` (the only place that holds it), run `cargo check`, and merge. Then
`gh workflow run release.yml -f dry_run=true` builds the installers of the three systems, installs each one and uses it. A tag, `v0.1.0`,
does the same and makes a draft release with the SHA-256 sums, that a person reads and publishes. These minutes are paid too.

`cargo: command not found`? Open a new terminal, or run `. "$HOME/.cargo/env"`. "Port 1420 is already in use"? Another copy of Horizon is running.

## Working on Horizon

1. Read [PRD V0](PRD-V0.md).
2. Pick an [issue](https://github.com/The-Basee/horizon/issues) that can start. The [work plan](docs/issues/README.md) shows the order, and the pages of the design.
3. An issue is made of parts. One part is one branch and one pull request. It is finished when the [definition of done](docs/definition-of-done.md) is met.
4. The rules of the code are in [`AGENTS.md`](AGENTS.md) and [`guides/`](guides/README.md), for people and for AI agents. Claude Code, OpenCode, Cursor and Codex read them on their own.

## Security

How to report a problem: [SECURITY.md](SECURITY.md). What was tested, and what is not protected: [docs/security.md](docs/security.md).

## Licence

[MIT](LICENSE). What others wrote keeps its own licence: [THIRD-PARTY.md](THIRD-PARTY.md), also in the app under "About Horizon". Names and logos
of other companies belong to their owners. There is no partnership with any of them.

To take part: [CONTRIBUTING.md](CONTRIBUTING.md).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark-theme.svg">
    <img src="docs/assets/logo-light-theme.svg" alt="Horizon" width="220">
  </picture>
</p>
