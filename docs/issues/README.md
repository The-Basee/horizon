# Horizon V0: issues

Source: [`PRD-V0.md`](../../PRD-V0.md) and the [design in Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-849). One file per issue. **The [GitHub issues](https://github.com/The-Basee/horizon/issues) win once they differ:** these files are the first version of their text.

- **25 issues.** Each page of the design has its own.
- An issue has one or more **parts**. A part is one pull request, on the branch `feat/<part>-<slug>`, with `Refs` to the issue.
- A part keeps the ID it had when it was an issue: `L0.3` is a part of the issue `L0.1`. The table at the end says where each one is.
- **ID** = area + phase + number. Areas: `O` setup and release, `C` core in Rust, `L` layout, `E` interface, `K` kit, `A` AI agents, `D` design, `W` website.
- A part can start when every part it needs is merged. An issue can start when its first part can.
- **Size** of a part: S = half a day or less, M = about one day, L = two days or more for one person with an agent.

## Pages

| Page | Issue | GitHub | Parts | Can start after | Design |
|---|---|---|---|---|---|
| Splash | [E1.3](E1.3-splash-page-from-night-to-dawn.md) | [#67](https://github.com/The-Basee/horizon/issues/67) | 1 | [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=36-2135) |
| Home | [E2.1](E2.1-home-page-latest-project-templates-recent-projects.md) | [#28](https://github.com/The-Basee/horizon/issues/28) | 3 | [C1.3](C1.1-core-data-sqlite-batches-undo-commands-and-events.md), [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-849) |
| Editor | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) | 7 | [C1.3](C1.1-core-data-sqlite-batches-undo-commands-and-events.md), [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md), [E1.1](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-1353) |
| Add a component | [E2.2](E2.2-add-a-component-page-type-a-name-press-enter.md) | [#29](https://github.com/The-Basee/horizon/issues/29) | 1 | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md), [K1.2](K1.2-kit-search-and-safe-import-of-files.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-2069) |
| Component details | [E2.5](E2.5-component-details-page.md) | [#32](https://github.com/The-Basee/horizon/issues/32) | 1 | [E2.2](E2.2-add-a-component-page-type-a-name-press-enter.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-1742) |
| Document | [E4.1](E4.1-document-page-arch-md-beside-the-diagram.md) | [#48](https://github.com/The-Basee/horizon/issues/48) | 2 | [C4.1](C4.1-document-storage-linked-folder-and-backup.md), [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-1353) |
| Kit | [E3.1](E3.1-kit-page-browse-icon-details-import.md) | [#45](https://github.com/The-Basee/horizon/issues/45) | 3 | [K3.2](K1.1-icon-kit-format-checklist-and-packs.md), [K3.3](K1.1-icon-kit-format-checklist-and-packs.md), [K1.2](K1.2-kit-search-and-safe-import-of-files.md), [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-2785) |
| Export | [E4.3](E4.3-export-page-choose-preview-copy-or-save.md) | [#52](https://github.com/The-Basee/horizon/issues/52) | 1 | [C4.3](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md), [E2.6](E1.2-editor-page-canvas-connections-groups-shortcuts.md), [E2.7](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-2411) |
| Connect an AI agent | [A1.4](A1.4-connect-an-ai-agent-page.md) | [#27](https://github.com/The-Basee/horizon/issues/27) | 1 | [A1.1](A1.1-agent-server-small-program-private-socket-app-on-demand.md), [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-3009) |
| Landing | [W5.1](W5.1-landing-page-of-the-website.md) | [#68](https://github.com/The-Basee/horizon/issues/68) | 1 | [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=16-2) |

## Everything else

| Issue | GitHub | Title | Parts | Can start after | Finished in |
|---|---|---|---|---|---|
| [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | [#7](https://github.com/The-Basee/horizon/issues/7) | Repository skeleton: Tauri 2, React and Rust | 1 | — | P0 |
| [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | [#9](https://github.com/The-Basee/horizon/issues/9) | Contract: diagram model and batch operations | 1 | [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | P0 |
| [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [#10](https://github.com/The-Basee/horizon/issues/10) | Interface base: tokens, components, window and sidebar | 1 | [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | P0 |
| [L0.1](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md) | [#11](https://github.com/The-Basee/horizon/issues/11) | Layout proof: benchmark, defect checker, choice of engine | 3 | [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | P0 |
| [C1.1](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | [#15](https://github.com/The-Basee/horizon/issues/15) | Core data: SQLite, batches, undo, commands and events | 3 | [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | P1 |
| [E1.1](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md) | [#19](https://github.com/The-Basee/horizon/issues/19) | Drawing and files: SVG scene, SVG, PNG and PDF | 3 | [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md), [L0.2](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md) | P4 |
| [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md) | [#18](https://github.com/The-Basee/horizon/issues/18) | Layout engine: place, stay stable, pins, tidy up | 4 | [L0.3](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md), [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | P2 |
| [A1.1](A1.1-agent-server-small-program-private-socket-app-on-demand.md) | [#24](https://github.com/The-Basee/horizon/issues/24) | Agent server: small program, private socket, app on demand | 2 | [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | P1 |
| [A1.2](A1.2-mcp-tools-projects-kit-diagram-picture-document.md) | [#25](https://github.com/The-Basee/horizon/issues/25) | MCP tools: projects, kit, diagram, picture, document | 3 | [A1.1](A1.1-agent-server-small-program-private-socket-app-on-demand.md), [K1.2](K1.2-kit-search-and-safe-import-of-files.md) | P4 |
| [K1.1](K1.1-icon-kit-format-checklist-and-packs.md) | [#21](https://github.com/The-Basee/horizon/issues/21) | Icon kit: format, checklist and packs | 4 | [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | P3 |
| [K1.2](K1.2-kit-search-and-safe-import-of-files.md) | [#22](https://github.com/The-Basee/horizon/issues/22) | Kit search and safe import of files | 2 | [K1.1](K1.1-icon-kit-format-checklist-and-packs.md), [C1.1](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | P3 |
| [C4.1](C4.1-document-storage-linked-folder-and-backup.md) | [#47](https://github.com/The-Basee/horizon/issues/47) | Document storage, linked folder and backup | 3 | [C1.3](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | P4 |
| [O0.2](O0.2-ci-on-three-systems-and-installers.md) | [#8](https://github.com/The-Basee/horizon/issues/8) | CI on three systems, and installers | 2 | [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | P5 |
| [O5.2](O5.2-quality-end-to-end-accessibility-speed-security.md) | [#62](https://github.com/The-Basee/horizon/issues/62) | Quality: end-to-end, accessibility, speed, security | 4 | [E4.3](E4.3-export-page-choose-preview-copy-or-save.md), [E4.1](E4.1-document-page-arch-md-beside-the-diagram.md), [L2.3](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md), [K3.5](E3.1-kit-page-browse-icon-details-import.md), [A1.3](A1.2-mcp-tools-projects-kit-diagram-picture-document.md), [C4.2](C4.1-document-storage-linked-folder-and-backup.md), [O0.2](O0.2-ci-on-three-systems-and-installers.md) | P5 |
| [O5.5](O5.5-release-v0-1-0-agent-guides-user-tests-documents.md) | [#65](https://github.com/The-Basee/horizon/issues/65) | Release v0.1.0: agent guides, user tests, documents | 4 | [A1.3](A1.2-mcp-tools-projects-kit-diagram-picture-document.md), [A4.1](A1.2-mcp-tools-projects-kit-diagram-picture-document.md) | P5 |

## Milestones

What can be shown at the end of each one.

**P0 · Foundations and proof**

- The 20 reference architectures are laid out with zero defects.
- A closed app answers a call from an agent, on the three systems.
- The team approves the design and the layout engine.

**P1 · From a prompt to a picture**

- One prompt to an agent gives a diagram that appears live in the app.
- The agent sees its own picture, corrects it and exports PNG and SVG.

**P2 · Editor by hand**

- The same diagram is built with the keyboard and mouse only.
- Adding a component barely moves the others. A moved component stays in place.
- One undo removes everything an agent did in one call.

**P3 · Full kit and import**

- 95 % of the 200 technologies are found with the right logo.
- An own icon is dropped on the canvas and used at once.
- The official AWS, Azure and Google Cloud packs are imported.

**P4 · Document and export**

- `arch.md` and its diagram are shown on GitHub from a linked folder.
- A diagram is copied as an image and pasted into slides. PDF works.
- An agent updates the document.

**P5 · Release**

- People outside the team install version 0.1.0 and export a first diagram in 10 minutes.
- Everything works with the network switched off.

## Labels

| Label | Colour | Use |
|---|---|---|
| `setup` | `#c5def5` | Project setup, configuration, tooling |
| `ci` | `#0e8a16` | CI and releases |
| `contract` | `#fbca04` | Shared types, operations, commands, MCP tools |
| `core` | `#5319e7` | Rust: data, rules, import, export |
| `layout` | `#e99695` | Placement and arrow routing |
| `screen` | `#1d76db` | A screen or a part of the interface |
| `kit` | `#f9d0c4` | Icons, packs and search |
| `mcp` | `#0052cc` | MCP server and agents |
| `export` | `#bfdadc` | Image, SVG and PDF files |
| `design` | `#d4c5f9` | Design work |
| `test` | `#bfd4f2` | Tests, checks, measures |
| `documentation` | `#0075ca` | Guides and documentation |
| `spike` | `#fef2c0` | Throwaway test that ends with a team decision |
| `should` | `#c2e0c6` | Can move to the next version if time is short |
| `bug` | `#d73a4a` | Found while testing |
| `blocked` | `#b60205` | Waiting on something: a comment says what |
| `approved` | `#0e8a16` | Tested by someone other than the author: closes the issue |
| `help-wanted` | `#008672` | Anyone can take it |

## Where each part is

| Part | Title | Size | Issue | GitHub |
|---|---|---|---|---|
| A0.1 | Spike: an agent calls the app while it is closed or hidden | M | [A1.1](A1.1-agent-server-small-program-private-socket-app-on-demand.md) | [#24](https://github.com/The-Basee/horizon/issues/24) |
| C0.1 | Contract: diagram model and batch operations | M | [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | [#9](https://github.com/The-Basee/horizon/issues/9) |
| D0.1 | Tokens, components, window and sidebar | M | [D0.1](D0.1-interface-base-tokens-components-window-and-sidebar.md) | [#10](https://github.com/The-Basee/horizon/issues/10) |
| L0.1 | Benchmark: 20 reference architectures | M | [L0.1](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md) | [#11](https://github.com/The-Basee/horizon/issues/11) |
| L0.2 | Automatic layout defect checker | M | [L0.1](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md) | [#11](https://github.com/The-Basee/horizon/issues/11) |
| L0.3 | Spike: choose the layout engine | L | [L0.1](L0.1-layout-proof-benchmark-defect-checker-choice-of-engine.md) | [#11](https://github.com/The-Basee/horizon/issues/11) |
| O0.1 | Repository skeleton: Tauri 2, React and the Rust workspace | M | [O0.1](O0.1-repository-skeleton-tauri-2-react-and-rust.md) | [#7](https://github.com/The-Basee/horizon/issues/7) |
| O0.2 | CI: checks and tests on macOS, Windows and Linux | S | [O0.2](O0.2-ci-on-three-systems-and-installers.md) | [#8](https://github.com/The-Basee/horizon/issues/8) |
| A1.1 | MCP server: small binary, private socket, app started on demand | L | [A1.1](A1.1-agent-server-small-program-private-socket-app-on-demand.md) | [#24](https://github.com/The-Basee/horizon/issues/24) |
| A1.2 | MCP tools: projects, kit search, read and edit | L | [A1.2](A1.2-mcp-tools-projects-kit-diagram-picture-document.md) | [#25](https://github.com/The-Basee/horizon/issues/25) |
| A1.3 | MCP tools: see, check, tidy and export | M | [A1.2](A1.2-mcp-tools-projects-kit-diagram-picture-document.md) | [#25](https://github.com/The-Basee/horizon/issues/25) |
| A1.4 | Connect an AI agent: screen with ready-to-copy setup | S | [A1.4](A1.4-connect-an-ai-agent-page.md) | [#27](https://github.com/The-Basee/horizon/issues/27) |
| C1.1 | SQLite: opening, schema and safe upgrades | M | [C1.1](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | [#15](https://github.com/The-Basee/horizon/issues/15) |
| C1.2 | Apply a batch: all or nothing, with undo | L | [C1.1](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | [#15](https://github.com/The-Basee/horizon/issues/15) |
| C1.3 | Commands and change events between Rust and the interface | M | [C1.1](C1.1-core-data-sqlite-batches-undo-commands-and-events.md) | [#15](https://github.com/The-Basee/horizon/issues/15) |
| C1.4 | Export to SVG and PNG | M | [E1.1](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md) | [#19](https://github.com/The-Basee/horizon/issues/19) |
| E1.1 | Drawing: components, groups, arrows and labels in SVG | L | [E1.1](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md) | [#19](https://github.com/The-Basee/horizon/issues/19) |
| E1.3 | Splash | M | [E1.3](E1.3-splash-page-from-night-to-dawn.md) | [#67](https://github.com/The-Basee/horizon/issues/67) |
| E1.2 | Canvas: show a diagram live | M | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| K1.1 | Kit format, build script and first pack | M | [K1.1](K1.1-icon-kit-format-checklist-and-packs.md) | [#21](https://github.com/The-Basee/horizon/issues/21) |
| K1.2 | Kit search | M | [K1.2](K1.2-kit-search-and-safe-import-of-files.md) | [#22](https://github.com/The-Basee/horizon/issues/22) |
| L1.1 | Layout worker: place a whole diagram | L | [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md) | [#18](https://github.com/The-Basee/horizon/issues/18) |
| E2.1 | Home: projects list, create, rename, duplicate, delete | M | [E2.1](E2.1-home-page-latest-project-templates-recent-projects.md) | [#28](https://github.com/The-Basee/horizon/issues/28) |
| E2.3 | Connect components and edit a connection | M | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E2.4 | Groups: create, nest, move in and out, ungroup | M | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E2.6 | Selection, copy and paste, undo, shortcuts and command list | M | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E2.7 | Light and dark themes, title and legend | S | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E2.8 | Quick text entry | M | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E2.2 | Add a component by typing its name | M | [E2.2](E2.2-add-a-component-page-type-a-name-press-enter.md) | [#29](https://github.com/The-Basee/horizon/issues/29) |
| E2.5 | Side panel: details of the selected item | M | [E2.5](E2.5-component-details-page.md) | [#32](https://github.com/The-Basee/horizon/issues/32) |
| L2.1 | Stable layout: a small change moves as little as possible | L | [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md) | [#18](https://github.com/The-Basee/horizon/issues/18) |
| L2.2 | Pins: a component moved by hand stays there | L | [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md) | [#18](https://github.com/The-Basee/horizon/issues/18) |
| L2.3 | Tidy up and directions | M | [L1.1](L1.1-layout-engine-place-stay-stable-pins-tidy-up.md) | [#18](https://github.com/The-Basee/horizon/issues/18) |
| C3.1 | Import a Mermaid flowchart | M | [E2.1](E2.1-home-page-latest-project-templates-recent-projects.md) | [#28](https://github.com/The-Basee/horizon/issues/28) |
| E3.1 | Kit browser | M | [E3.1](E3.1-kit-page-browse-icon-details-import.md) | [#45](https://github.com/The-Basee/horizon/issues/45) |
| K3.1 | Checklist of 200 technologies and register of asset terms | M | [K1.1](K1.1-icon-kit-format-checklist-and-packs.md) | [#21](https://github.com/The-Basee/horizon/issues/21) |
| K3.2 | Technology pack | L | [K1.1](K1.1-icon-kit-format-checklist-and-packs.md) | [#21](https://github.com/The-Basee/horizon/issues/21) |
| K3.3 | Generic, interface, group and illustration packs | L | [K1.1](K1.1-icon-kit-format-checklist-and-packs.md) | [#21](https://github.com/The-Basee/horizon/issues/21) |
| K3.4 | Import an asset safely | M | [K1.2](K1.2-kit-search-and-safe-import-of-files.md) | [#22](https://github.com/The-Basee/horizon/issues/22) |
| K3.5 | Import screen: drop, paste or choose files | M | [E3.1](E3.1-kit-page-browse-icon-details-import.md) | [#45](https://github.com/The-Basee/horizon/issues/45) |
| K3.6 | Import a ZIP and the official cloud packs | L | [E3.1](E3.1-kit-page-browse-icon-details-import.md) | [#45](https://github.com/The-Basee/horizon/issues/45) |
| A4.1 | MCP tools: document and import of assets | M | [A1.2](A1.2-mcp-tools-projects-kit-diagram-picture-document.md) | [#25](https://github.com/The-Basee/horizon/issues/25) |
| C4.3 | Export to PDF | S | [E1.1](E1.1-drawing-and-files-svg-scene-svg-png-and-pdf.md) | [#19](https://github.com/The-Basee/horizon/issues/19) |
| C4.1 | Document: storage and commands | S | [C4.1](C4.1-document-storage-linked-folder-and-backup.md) | [#47](https://github.com/The-Basee/horizon/issues/47) |
| C4.2 | Link a project to a folder and keep both in step | L | [C4.1](C4.1-document-storage-linked-folder-and-backup.md) | [#47](https://github.com/The-Basee/horizon/issues/47) |
| E4.1 | Document, Both and Canvas views | L | [E4.1](E4.1-document-page-arch-md-beside-the-diagram.md) | [#48](https://github.com/The-Basee/horizon/issues/48) |
| E4.2 | Components table and links between document and diagram | M | [E4.1](E4.1-document-page-arch-md-beside-the-diagram.md) | [#48](https://github.com/The-Basee/horizon/issues/48) |
| E4.3 | Export dialog and copy as image | M | [E4.3](E4.3-export-page-choose-preview-copy-or-save.md) | [#52](https://github.com/The-Basee/horizon/issues/52) |
| A5.1 | Agent instructions, and tests with three clients | M | [O5.5](O5.5-release-v0-1-0-agent-guides-user-tests-documents.md) | [#65](https://github.com/The-Basee/horizon/issues/65) |
| C5.2 | Backup and restore of all data | S | [C4.1](C4.1-document-storage-linked-folder-and-backup.md) | [#47](https://github.com/The-Basee/horizon/issues/47) |
| C5.1 | Security review | M | [O5.2](O5.2-quality-end-to-end-accessibility-speed-security.md) | [#62](https://github.com/The-Basee/horizon/issues/62) |
| E5.1 | Starter templates | M | [E2.1](E2.1-home-page-latest-project-templates-recent-projects.md) | [#28](https://github.com/The-Basee/horizon/issues/28) |
| E5.2 | Show what the agent changed | S | [E1.2](E1.2-editor-page-canvas-connections-groups-shortcuts.md) | [#20](https://github.com/The-Basee/horizon/issues/20) |
| E5.3 | Keyboard and accessibility pass | M | [O5.2](O5.2-quality-end-to-end-accessibility-speed-security.md) | [#62](https://github.com/The-Basee/horizon/issues/62) |
| L5.1 | Speed and size budget | M | [O5.2](O5.2-quality-end-to-end-accessibility-speed-security.md) | [#62](https://github.com/The-Basee/horizon/issues/62) |
| O5.1 | Installers for macOS, Windows and Linux | L | [O0.2](O0.2-ci-on-three-systems-and-installers.md) | [#8](https://github.com/The-Basee/horizon/issues/8) |
| O5.2 | End-to-end tests of the real app on three systems | L | [O5.2](O5.2-quality-end-to-end-accessibility-speed-security.md) | [#62](https://github.com/The-Basee/horizon/issues/62) |
| O5.3 | Timed tests with people outside the team | M | [O5.5](O5.5-release-v0-1-0-agent-guides-user-tests-documents.md) | [#65](https://github.com/The-Basee/horizon/issues/65) |
| O5.4 | README, guides and licence notices | M | [O5.5](O5.5-release-v0-1-0-agent-guides-user-tests-documents.md) | [#65](https://github.com/The-Basee/horizon/issues/65) |
| O5.5 | Release v0.1.0 | S | [O5.5](O5.5-release-v0-1-0-agent-guides-user-tests-documents.md) | [#65](https://github.com/The-Basee/horizon/issues/65) |
| W5.1 | Landing page | M | [W5.1](W5.1-landing-page-of-the-website.md) | [#68](https://github.com/The-Basee/horizon/issues/68) |
