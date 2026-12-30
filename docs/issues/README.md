# Horizon V0: issues

Source: [`PRD-V0.md`](../../PRD-V0.md). One file per issue. **The [GitHub issues](https://github.com/The-Basee/horizon/issues) are the reference once published:** these files are the first version of their text.

- **59 issues** in 6 phases, each phase with its parent issue (`P0` to `P5`) and its milestone.
- **ID** = area + phase + number. Areas: `O` setup and release, `C` core in Rust, `L` layout, `E` interface, `K` kit, `A` AI agents, `D` design.
- **Size:** S = half a day or less, M = about one day, L = two days or more for one person with an agent. These are first guesses, to correct after P0.
- An issue can start when every issue in "Depends on" is merged.

## Labels

| Label | Colour | Use |
|---|---|---|
| `phase` | `#ededed` | Parent issue of a phase |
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

## Where to start

- **Can start now:** [O0.1](O0.1-repository-skeleton-tauri-2-react-and-the-rust-workspace.md), [D0.1](D0.1-design-tokens-component-looks-and-v0-screens.md). Then [O0.2](O0.2-ci-checks-and-tests-on-macos-windows-and-linux.md), [C0.1](C0.1-contract-diagram-model-and-batch-operations.md), [A0.1](A0.1-spike-an-agent-calls-the-app-while-it-is-closed-or-hidden.md).
- **Longest chain (12 issues):** [O0.1](O0.1-repository-skeleton-tauri-2-react-and-the-rust-workspace.md) → [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) → [L0.1](L0.1-benchmark-20-reference-architectures.md) → [L0.2](L0.2-automatic-layout-defect-checker.md) → [L0.3](L0.3-spike-choose-the-layout-engine.md) → [L1.1](L1.1-layout-worker-place-a-whole-diagram.md) → [E1.2](E1.2-canvas-show-a-diagram-live.md) → [E2.3](E2.3-connect-components-and-edit-a-connection.md) → [E2.6](E2.6-selection-copy-and-paste-undo-shortcuts-and-command-list.md) → [E4.3](E4.3-export-dialog-and-copy-as-image.md) → [O5.2](O5.2-end-to-end-tests-of-the-real-app-on-three-systems.md) → [O5.5](O5.5-release-v0-1-0.md). A delay here delays the release.
- **Block the most work:** [O0.1](O0.1-repository-skeleton-tauri-2-react-and-the-rust-workspace.md) (57), [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) (54), [C1.1](C1.1-sqlite-opening-schema-and-safe-upgrades.md) (43), [C1.2](C1.2-apply-a-batch-all-or-nothing-with-undo.md) (40), [C1.3](C1.3-commands-and-change-events-between-rust-and-the-interface.md) (39), [D0.1](D0.1-design-tokens-component-looks-and-v0-screens.md) (38).
- **Team decisions inside the issues:** D0.1 (look), L0.3 (layout engine), A0.1 (app in the background), K3.1 (200 technologies), and the questions Q-V1, Q-V2 and Q-V4 of the PRD.

## [P0](P0.md) · Foundations and proof

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [O0.1](O0.1-repository-skeleton-tauri-2-react-and-the-rust-workspace.md) | [#7](https://github.com/The-Basee/horizon/issues/7) | Repository skeleton: Tauri 2, React and the Rust workspace | `setup` | M | — |
| [O0.2](O0.2-ci-checks-and-tests-on-macos-windows-and-linux.md) | [#8](https://github.com/The-Basee/horizon/issues/8) | CI: checks and tests on macOS, Windows and Linux | `setup`, `ci` | S | O0.1 |
| [C0.1](C0.1-contract-diagram-model-and-batch-operations.md) | [#9](https://github.com/The-Basee/horizon/issues/9) | Contract: diagram model and batch operations | `core`, `contract` | M | O0.1 |
| [D0.1](D0.1-design-tokens-component-looks-and-v0-screens.md) | [#10](https://github.com/The-Basee/horizon/issues/10) | Design: tokens, component looks and V0 screens | `design` | L | — |
| [L0.1](L0.1-benchmark-20-reference-architectures.md) | [#11](https://github.com/The-Basee/horizon/issues/11) | Benchmark: 20 reference architectures | `layout`, `test` | M | C0.1 |
| [L0.2](L0.2-automatic-layout-defect-checker.md) | [#12](https://github.com/The-Basee/horizon/issues/12) | Automatic layout defect checker | `layout`, `test` | M | L0.1 |
| [L0.3](L0.3-spike-choose-the-layout-engine.md) | [#13](https://github.com/The-Basee/horizon/issues/13) | Spike: choose the layout engine | `layout`, `spike` | L | L0.2 |
| [A0.1](A0.1-spike-an-agent-calls-the-app-while-it-is-closed-or-hidden.md) | [#14](https://github.com/The-Basee/horizon/issues/14) | Spike: an agent calls the app while it is closed or hidden | `mcp`, `spike` | M | O0.1 |

## [P1](P1.md) · From a prompt to a picture

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [C1.1](C1.1-sqlite-opening-schema-and-safe-upgrades.md) | [#15](https://github.com/The-Basee/horizon/issues/15) | SQLite: opening, schema and safe upgrades | `core` | M | C0.1 |
| [C1.2](C1.2-apply-a-batch-all-or-nothing-with-undo.md) | [#16](https://github.com/The-Basee/horizon/issues/16) | Apply a batch: all or nothing, with undo | `core` | L | C1.1 |
| [C1.3](C1.3-commands-and-change-events-between-rust-and-the-interface.md) | [#17](https://github.com/The-Basee/horizon/issues/17) | Commands and change events between Rust and the interface | `core`, `contract` | M | C1.2 |
| [L1.1](L1.1-layout-worker-place-a-whole-diagram.md) | [#18](https://github.com/The-Basee/horizon/issues/18) | Layout worker: place a whole diagram | `layout` | L | L0.3, D0.1 |
| [E1.1](E1.1-drawing-components-groups-arrows-and-labels-in-svg.md) | [#19](https://github.com/The-Basee/horizon/issues/19) | Drawing: components, groups, arrows and labels in SVG | `screen` | L | D0.1, L0.2 |
| [E1.2](E1.2-canvas-show-a-diagram-live.md) | [#20](https://github.com/The-Basee/horizon/issues/20) | Canvas: show a diagram live | `screen` | M | C1.3, L1.1, E1.1 |
| [K1.1](K1.1-kit-format-build-script-and-first-pack.md) | [#21](https://github.com/The-Basee/horizon/issues/21) | Kit format, build script and first pack | `kit` | M | C0.1 |
| [K1.2](K1.2-kit-search.md) | [#22](https://github.com/The-Basee/horizon/issues/22) | Kit search | `kit`, `core` | M | K1.1, C1.1 |
| [C1.4](C1.4-export-to-svg-and-png.md) | [#23](https://github.com/The-Basee/horizon/issues/23) | Export to SVG and PNG | `core`, `export` | M | E1.1, L1.1, C1.3 |
| [A1.1](A1.1-mcp-server-small-binary-private-socket-app-started-on-demand.md) | [#24](https://github.com/The-Basee/horizon/issues/24) | MCP server: small binary, private socket, app started on demand | `mcp` | L | A0.1, C1.3 |
| [A1.2](A1.2-mcp-tools-projects-kit-search-read-and-edit.md) | [#25](https://github.com/The-Basee/horizon/issues/25) | MCP tools: projects, kit search, read and edit | `mcp`, `contract` | L | A1.1, K1.2 |
| [A1.3](A1.3-mcp-tools-see-check-tidy-and-export.md) | [#26](https://github.com/The-Basee/horizon/issues/26) | MCP tools: see, check, tidy and export | `mcp` | M | A1.2, C1.4 |
| [A1.4](A1.4-connect-an-ai-agent-screen-with-ready-to-copy-setup.md) | [#27](https://github.com/The-Basee/horizon/issues/27) | Connect an AI agent: screen with ready-to-copy setup | `screen`, `mcp` | S | A1.1, D0.1 |

## [P2](P2.md) · Editor by hand

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [E2.1](E2.1-home-projects-list-create-rename-duplicate-delete.md) | [#28](https://github.com/The-Basee/horizon/issues/28) | Home: projects list, create, rename, duplicate, delete | `screen` | M | C1.3, D0.1 |
| [E2.2](E2.2-add-a-component-by-typing-its-name.md) | [#29](https://github.com/The-Basee/horizon/issues/29) | Add a component by typing its name | `screen` | M | E1.2, K1.2 |
| [E2.3](E2.3-connect-components-and-edit-a-connection.md) | [#30](https://github.com/The-Basee/horizon/issues/30) | Connect components and edit a connection | `screen` | M | E1.2 |
| [E2.4](E2.4-groups-create-nest-move-in-and-out-ungroup.md) | [#31](https://github.com/The-Basee/horizon/issues/31) | Groups: create, nest, move in and out, ungroup | `screen` | M | E1.2 |
| [E2.5](E2.5-side-panel-details-of-the-selected-item.md) | [#32](https://github.com/The-Basee/horizon/issues/32) | Side panel: details of the selected item | `screen` | M | E2.2 |
| [L2.1](L2.1-stable-layout-a-small-change-moves-as-little-as-possible.md) | [#33](https://github.com/The-Basee/horizon/issues/33) | Stable layout: a small change moves as little as possible | `layout` | L | E1.2 |
| [L2.2](L2.2-pins-a-component-moved-by-hand-stays-there.md) | [#34](https://github.com/The-Basee/horizon/issues/34) | Pins: a component moved by hand stays there | `layout`, `screen` | L | L2.1 |
| [L2.3](L2.3-tidy-up-and-directions.md) | [#35](https://github.com/The-Basee/horizon/issues/35) | Tidy up and directions | `layout`, `screen` | M | L2.2 |
| [E2.6](E2.6-selection-copy-and-paste-undo-shortcuts-and-command-list.md) | [#36](https://github.com/The-Basee/horizon/issues/36) | Selection, copy and paste, undo, shortcuts and command list | `screen` | M | E2.3, E2.4 |
| [E2.7](E2.7-light-and-dark-themes-title-and-legend.md) | [#37](https://github.com/The-Basee/horizon/issues/37) | Light and dark themes, title and legend | `screen` | S | E1.2 |
| [E2.8](E2.8-quick-text-entry.md) | [#38](https://github.com/The-Basee/horizon/issues/38) | Quick text entry | `screen`, `should` | M | E2.2, E2.3 |

## [P3](P3.md) · Full kit and import

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [K3.1](K3.1-checklist-of-200-technologies-and-register-of-asset-terms.md) | [#39](https://github.com/The-Basee/horizon/issues/39) | Checklist of 200 technologies and register of asset terms | `kit`, `documentation` | M | K1.1 |
| [K3.2](K3.2-technology-pack.md) | [#40](https://github.com/The-Basee/horizon/issues/40) | Technology pack | `kit` | L | K3.1 |
| [K3.3](K3.3-generic-interface-group-and-illustration-packs.md) | [#41](https://github.com/The-Basee/horizon/issues/41) | Generic, interface, group and illustration packs | `kit`, `design` | L | K3.1, D0.1 |
| [K3.4](K3.4-import-an-asset-safely.md) | [#42](https://github.com/The-Basee/horizon/issues/42) | Import an asset safely | `core`, `kit` | M | K1.2 |
| [K3.5](K3.5-import-screen-drop-paste-or-choose-files.md) | [#43](https://github.com/The-Basee/horizon/issues/43) | Import screen: drop, paste or choose files | `screen`, `kit` | M | K3.4, E2.2 |
| [K3.6](K3.6-import-a-zip-and-the-official-cloud-packs.md) | [#44](https://github.com/The-Basee/horizon/issues/44) | Import a ZIP and the official cloud packs | `kit`, `screen` | L | K3.5, K3.1 |
| [E3.1](E3.1-kit-browser.md) | [#45](https://github.com/The-Basee/horizon/issues/45) | Kit browser | `screen`, `should` | M | K3.2, K3.3 |
| [C3.1](C3.1-import-a-mermaid-flowchart.md) | [#46](https://github.com/The-Basee/horizon/issues/46) | Import a Mermaid flowchart | `core`, `should` | M | E2.2 |

## [P4](P4.md) · Document and export

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [C4.1](C4.1-document-storage-and-commands.md) | [#47](https://github.com/The-Basee/horizon/issues/47) | Document: storage and commands | `core` | S | C1.3 |
| [E4.1](E4.1-document-both-and-canvas-views.md) | [#48](https://github.com/The-Basee/horizon/issues/48) | Document, Both and Canvas views | `screen` | L | C4.1, E1.2 |
| [C4.2](C4.2-link-a-project-to-a-folder-and-keep-both-in-step.md) | [#49](https://github.com/The-Basee/horizon/issues/49) | Link a project to a folder and keep both in step | `core`, `screen` | L | C4.1, C1.4, K3.4 |
| [E4.2](E4.2-components-table-and-links-between-document-and-diagram.md) | [#50](https://github.com/The-Basee/horizon/issues/50) | Components table and links between document and diagram | `screen`, `core`, `should` | M | E4.1 |
| [C4.3](C4.3-export-to-pdf.md) | [#51](https://github.com/The-Basee/horizon/issues/51) | Export to PDF | `core`, `export` | S | C1.4 |
| [E4.3](E4.3-export-dialog-and-copy-as-image.md) | [#52](https://github.com/The-Basee/horizon/issues/52) | Export dialog and copy as image | `screen`, `export` | M | C4.3, E2.6, E2.7 |
| [A4.1](A4.1-mcp-tools-document-and-import-of-assets.md) | [#53](https://github.com/The-Basee/horizon/issues/53) | MCP tools: document and import of assets | `mcp` | M | A1.2, C4.1, K3.4 |

## [P5](P5.md) · Release

| Issue | GitHub | Title | Labels | Size | Blocked by |
|---|---|---|---|---|---|
| [E5.1](E5.1-starter-templates.md) | [#54](https://github.com/The-Basee/horizon/issues/54) | Starter templates | `screen`, `kit`, `should` | M | E2.1, K3.2, K3.3 |
| [E5.2](E5.2-show-what-the-agent-changed.md) | [#55](https://github.com/The-Basee/horizon/issues/55) | Show what the agent changed | `screen`, `should` | S | A1.2, E2.6 |
| [A5.1](A5.1-agent-instructions-and-tests-with-three-clients.md) | [#56](https://github.com/The-Basee/horizon/issues/56) | Agent instructions, and tests with three clients | `mcp`, `documentation`, `test` | M | A1.3, A4.1 |
| [E5.3](E5.3-keyboard-and-accessibility-pass.md) | [#57](https://github.com/The-Basee/horizon/issues/57) | Keyboard and accessibility pass | `screen`, `test` | M | E4.3, E4.1, K3.5, E2.5, L2.3 |
| [L5.1](L5.1-speed-and-size-budget.md) | [#58](https://github.com/The-Basee/horizon/issues/58) | Speed and size budget | `test`, `layout` | M | L2.3, K3.2, K3.3, C4.3, A1.3 |
| [C5.1](C5.1-security-review.md) | [#59](https://github.com/The-Basee/horizon/issues/59) | Security review | `test`, `core` | M | A4.1, C4.2, K3.6, E4.1 |
| [C5.2](C5.2-backup-and-restore-of-all-data.md) | [#60](https://github.com/The-Basee/horizon/issues/60) | Backup and restore of all data | `core`, `screen`, `should` | S | E2.1 |
| [O5.1](O5.1-installers-for-macos-windows-and-linux.md) | [#61](https://github.com/The-Basee/horizon/issues/61) | Installers for macOS, Windows and Linux | `setup`, `ci` | L | O0.2, A1.1 |
| [O5.2](O5.2-end-to-end-tests-of-the-real-app-on-three-systems.md) | [#62](https://github.com/The-Basee/horizon/issues/62) | End-to-end tests of the real app on three systems | `test`, `ci` | L | E4.3, E4.1, L2.3, K3.5, A1.3, C4.2, O0.2 |
| [O5.3](O5.3-timed-tests-with-people-outside-the-team.md) | [#63](https://github.com/The-Basee/horizon/issues/63) | Timed tests with people outside the team | `test` | M | O5.1, E4.3, K3.2, K3.3 |
| [O5.4](O5.4-readme-guides-and-licence-notices.md) | [#64](https://github.com/The-Basee/horizon/issues/64) | README, guides and licence notices | `documentation` | M | O5.1, K3.1, A5.1 |
| [O5.5](O5.5-release-v0-1-0.md) | [#65](https://github.com/The-Basee/horizon/issues/65) | Release v0.1.0 | `setup`, `ci` | S | O5.2, O5.3, O5.4, C5.1, L5.1, E5.3 |
