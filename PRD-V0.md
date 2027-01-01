# PRD V0 — Horizon desktop app

| Field | Value |
|---|---|
| Product | **Horizon** (working name) |
| Release | **V0**: the desktop app, for one person and their AI agent |
| Document status | **DRAFT v0.1, for team review** |
| Created / updated | 2026-12-30 |
| Related docs | [`PRD.md`](PRD.md): the whole product, all releases, and the detail of each `FR-…` requirement cited here. [`docs/issues/`](docs/issues/README.md): the work, split into issues |

**How to read this document**

- §2 to §5 describe the app. §6 to §9 describe how it is built. §10 to §15 describe how we know it is finished.
- `FR-…` IDs without a definition here are defined in `PRD.md` §8. New IDs in this document use the areas `APP` (desktop app) and `DAT` (local data).
- Priority: `[M]` Must, `[S]` Should, `[C]` Could.
- Where this document and `PRD.md` differ, **this document wins for V0**.
- Library versions were checked on 2026-12-30.

---

## 1. Summary

Horizon V0 is an **installable desktop app** for macOS, Windows and Linux. A developer describes a system by typing or through their AI agent. The app finds the icons, places the components, routes the arrows and exports a clean picture.

- **It works fully offline.** The kit, the layout, the export and the MCP server are inside the app.
- **It is free, with no account.** All data is in a local SQLite database.
- **It has its own MCP server on the computer.** Claude Code, Cursor or any MCP client can use it. The agent may need the internet for its own model. Horizon does not.

---

## 2. Scope

### 2.1 In V0

| Block | What the user gets |
|---|---|
| **Projects** | Create, open, rename, duplicate, delete. Start from a template. Link a project to a code folder |
| **Editor** | Add components by typing, connect them, group them, edit details, undo everything, light and dark themes |
| **Automatic layout** | Placement, arrows and labels with no manual fixing. Components moved by hand stay in place |
| **Kit** | Technologies, generic components, interface icons, groups, illustrations, clouds |
| **Import** | SVG, PNG, JPG, WebP, ZIP of icons, official cloud icon packs, Mermaid flowcharts |
| **Document** | `arch.md` beside the diagram, in three views |
| **Export** | PNG, SVG, PDF, copy as image |
| **AI agents** | Local MCP server that can do everything needed to build, check and export a diagram |

### 2.2 Not in V0

| Not in V0 | When |
|---|---|
| Self-hosting and use in a browser (`FR-HST`) | Release 1 |
| Real-time collaboration, accounts, comments (`FR-COL`) | Release 2 |
| Schema builder, migration and seeding scripts | Later, own PRD |
| Mobile app | Later |
| AI inside the app, chat panel, API keys | Not planned (D-07) |
| Several diagrams per project in the interface | After V0. The database already allows it |
| Automatic updates of the app | After V0 (Q-V3) |

---

## 3. The app, screen by screen

### 3.1 Home

The first screen. It shows recent projects with a small picture of each diagram.

- Actions: **New project**, **Open folder**, **Start from a template**, search, rename, duplicate, delete.
- A deleted project goes to a trash for 30 days.
- The first launch shows one example project and a link to "Connect an AI agent".

### 3.2 Editor

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ‹ Projects   my-project      [ Document | Both | Canvas ]  Tidy  Export  │
├────────────────────────────┬──────────────────────────────┬──────────────┤
│ # Architecture             │  ┌ Client ──┐   ┌ Server ──┐ │ PostgreSQL   │
│                            │  │ Next.js  ├──►│ REST API │ │ Subtitle ___ │
│ ## Overview                │  └──────────┘   │   │ SQL  │ │ Icon  [ ▦ ]  │
│ The web app calls ...      │                 │   ▼      │ │ Form  Card   │
│                            │                 │ Postgres │ │ Group Server │
│ ## Components              │                 └──────────┘ │ Pinned  no   │
│ | Name | Technology |      │  ⌨ postg▏                    │              │
└────────────────────────────┴──────────────────────────────┴──────────────┘
```

| Action | How |
|---|---|
| Add a component | Press `A` or `/`, type part of a name, press Enter |
| Connect | Drag from one component to another, or press `C` and pick the target |
| Group | Select items, press `G`, type a name |
| Edit | Double-click to rename. The side panel holds the other details |
| Quick entry | Press `Q`, type `api > postgres: SQL` |
| Tidy up | Press `T` |
| Undo / redo | Usual shortcuts, agent changes included |
| All commands | `Cmd/Ctrl + K` |

### 3.3 Kit browser

A side panel with packs and categories, recently used first. It shows the source and terms of each asset. **Import** adds the user's own files, which appear in the same search.

### 3.4 Document

A Markdown editor for `arch.md` with preview. The diagram can be shown inside it. When the project is linked to a folder, the file is written there.

### 3.5 Export

One dialog: format, size, theme, background, whole diagram or selection. **Copy as image** is one click, without the dialog.

### 3.6 Connect an AI agent

One screen that shows, for each known client, the exact command or configuration to paste, a **Copy** button, and whether an agent is connected now.

---

## 4. Main flows

**Flow 1: by hand.** Home → New project → type and connect components → Copy as image → paste into the slides.

**Flow 2: with an agent.** In a code repository, the user asks their agent "draw the architecture of this project with Horizon". The agent creates the project, searches the kit, sends one batch of changes, looks at the picture, corrects it, and exports. The user sees it happen live, and adjusts by hand.

**Flow 3: keep it up to date.** The project is linked to the repository. The agent changes the code, then the diagram and `arch.md`. The user reviews all three in the same git commit.

---

## 5. Requirements for V0

### 5.1 Requirements taken from PRD.md

| Area | Must in V0 | Should in V0 |
|---|---|---|
| Editor | FR-EDT-001 to 009 | FR-EDT-010, 011, 012 |
| Layout | FR-LAY-001 to 007, 009 | FR-LAY-008 |
| Kit | FR-KIT-001 to 007 | FR-KIT-008 |
| Import | FR-IMP-001 to 006 | FR-IMP-007, 008 |
| Document | FR-DOC-001 to 006 | FR-DOC-007 to 009 |
| Export | FR-EXP-001 to 005 | FR-EXP-006 |
| Agents | FR-MCP-001 to 009 | FR-MCP-010, 011 |

`FR-PRJ-001` to `005` are replaced by the `DAT` requirements below, because V0 stores projects in SQLite.

### 5.2 Desktop app (APP)

- **FR-APP-001 [M]** The app shall install and run on macOS (Apple silicon and Intel), Windows 10 or later, and Linux (AppImage, `.deb` and `.rpm`).
- **FR-APP-002 [M]** After installation, every feature shall work with no network connection. The app itself makes no network request.
- **FR-APP-003 [M]** Only one copy of the app shall run at a time. Opening it again shows the existing window.
- **FR-APP-004 [M]** WHEN an agent calls the MCP server and the app is closed, the system shall start the app in the background and answer the call.
- **FR-APP-005 [M]** WHILE an agent is connected and the window is closed, the app shall keep running with a visible icon in the system tray or menu bar, and a way to quit.
- **FR-APP-006 [M]** The app shall ask before closing only when work would be lost. Automatic saving makes this rare.
- **FR-APP-007 [S]** The app shall remember its window size, the open project and the view.

### 5.3 Local data (DAT)

- **FR-DAT-001 [M]** All projects, diagrams, documents and imported assets shall be stored in one local SQLite database.
- **FR-DAT-002 [M]** Each change shall be saved immediately and completely, or not at all.
- **FR-DAT-003 [M]** WHEN a new version of the app changes the database, it shall first make a copy, then update. IF the update fails, THEN the app shall keep the copy and explain what to do.
- **FR-DAT-004 [M]** The user shall be able to link a project to a folder. WHILE linked, the app writes to that folder:
  - `arch.md`: the document;
  - `horizon/diagram.svg`: the picture, shown by `arch.md` on GitHub;
  - `horizon/diagram.json`: the diagram as readable, stable text, so that it can be reviewed in git and opened by a teammate.
- **FR-DAT-005 [M]** WHEN one of these files changes outside the app, the app shall load the change. IF both sides changed, THEN it shall ask which version to keep and keep a copy of the other.
- **FR-DAT-006 [M]** WHEN the user opens a folder that contains `horizon/diagram.json`, the app shall create a project from it, including its imported assets.
- **FR-DAT-007 [S]** The user shall be able to save a backup of all data to one file, and restore it.

---

## 6. Tech stack

Decided by the team: **Tauri** and **SQLite**. The rest is proposed here.

| Part | Choice | Version | Licence | Why this one |
|---|---|---|---|---|
| Desktop shell | **Tauri** | 2.13 | MIT / Apache-2.0 | Team decision. Small installers, Rust core, one web interface for three systems |
| Database | **SQLite** through **rusqlite**, `bundled` | 0.44 | MIT | Team decision for SQLite. The same SQLite on every system, with full-text search (FTS5) included. All access from Rust, never from the interface |
| Core language | **Rust** | stable | — | Comes with Tauri. Holds the data, the rules, the import and the export |
| Interface | **React** + **TypeScript** | 19.3 / 7.1 | MIT / Apache-2.0 | The team already uses it |
| Build tool | **Vite** | 8.4 | MIT | Standard with Tauri |
| Styling | **Tailwind CSS** + **shadcn/ui** | 4.3 | MIT | Ready components, already known by the team |
| Canvas | **React Flow** (`@xyflow/react`) | 13.1 | MIT | Zoom, pan, selection, dragging and connecting are ready. We draw our own components inside |
| Placement | **ELK** (`elkjs`) | 0.12 | EPL-2.0 or GPL-3.0+ | Layered layout with nested groups, arrows and labels. *Proposed by [L0.3](docs/decisions/layout-engine.md), to be confirmed by the team* |
| Arrow routing | ELK, and our own `src/layout/router.ts` when a component was moved by hand | — | — | ELK cannot keep a component at a place. libavoid does not place labels and has an LGPL licence; our router has no defect on the 20 benchmarks with every component pinned |
| Interface state | **Zustand** | 5.1 | MIT | Small; enough for a view of data owned by Rust |
| Rust ↔ TypeScript types | **tauri-specta** | 2.0.0-rc.30, pinned | MIT | Types generated from Rust, so the two sides cannot disagree. 1.0 only works with Tauri 1; the 2.0 line has no final release yet |
| Document editor | **CodeMirror** + `react-markdown` | 6 / 10.1 | MIT | Edits real Markdown, so `arch.md` is never rewritten behind the user's back |
| PNG export | **resvg** | see note | MIT / Apache-2.0 | Same picture on every system, no browser needed |
| PDF export | **svg2pdf** | 0.13 | MIT / Apache-2.0 | Vector PDF from the same SVG |
| SVG cleaning | **usvg** | see note | MIT / Apache-2.0 | Rewrites an SVG using only drawing elements. Scripts and links cannot survive |
| MCP server | **rmcp** (official Rust SDK) | 3.17 | Apache-2.0 | No Node.js needed on the user's computer |
| Folder watching | **notify** | 9.0 | CC0-1.0 | Detects changes to `arch.md` |
| Fonts | **Inter** and **Noto Sans Arabic**, included | — | OFL-1.1 | The same text size on the canvas and in exports |
| Tests | **cargo test**, **Vitest**, **WebdriverIO** with its Tauri service | — | — | WebdriverIO drives the real app on the three systems |
| Code quality | **clippy**, **rustfmt**, **Biome** | — | — | One command: `pnpm check` |
| CI and installers | **GitHub Actions** with `tauri-action` | — | — | Builds for three systems on each tag |

**Notes**

- `resvg` and `usvg` are at 0.51, but `svg2pdf` depends on an older `usvg`. Use the `resvg` / `usvg` version that `svg2pdf` needs, so that PNG and PDF share one engine.
- `elkjs` and `libavoid-js` have licences with sharing conditions. We use them unmodified, as separate files, with their notices. Check this against our own licence before the release (O5.4).

**Considered and not chosen**

| Alternative | Why not |
|---|---|
| Electron | Tauri is the team's decision; Electron also gives much larger installers |
| `tauri-plugin-sql` | It lets the interface send SQL directly. The rules would then be split between the interface and the MCP server |
| tldraw, Excalidraw as canvas | Made for free drawing. We would fight their manual placement |
| MCP server in Node.js | The user would need Node.js, and the diagram rules would exist twice |
| MCP over local HTTP | Opens a network port that web pages can try to reach. A private local socket is safer |

---

## 7. Architecture

### 7.1 Parts

```text
 AI agent (Claude Code, Cursor, …)
        │ stdio, MCP
        ▼
 ┌──────────────┐   private local socket   ┌────────────────────────────────┐
 │ horizon-mcp  ├─────────────────────────►│ Horizon app (one process)      │
 │ small binary │  starts the app if needed│                                │
 └──────────────┘                          │  Rust: horizon-core            │
                                           │   rules · SQLite · kit search  │
                                           │   import · export · folder sync│
                                           │      ▲ commands   │ events     │
                                           │      │            ▼            │
                                           │  Web view: React               │
                                           │   canvas · document · dialogs  │
                                           │   layout worker (ELK, libavoid)│
                                           └────────────────────────────────┘
```

### 7.2 Rules

1. **One process owns the data.** Only the app opens the database. `horizon-mcp` only passes messages, so there are never two writers.
2. **One way to change a diagram.** The interface and the agent send the same **batch of operations** to the same Rust function.
3. **One way to draw.** The canvas and the export use the same SVG components. What the user sees is what they export.
4. **The layout is computed, not chosen.** Only pinned positions are saved as user data. Everything else can be computed again.
5. **The interface never touches SQL or the file system.** It only calls typed commands.

### 7.3 What happens when something changes

1. The interface or an agent sends a batch, for example "add Redis, connect API to Redis".
2. Rust checks it and applies it in one SQLite transaction, with its reverse for undo. The diagram's `revision` goes up by one.
3. Rust sends a `diagram-changed` event to the web view.
4. The layout worker computes positions and arrows for this revision. The canvas moves to the new positions.
5. The computed layout is saved with its revision number.
6. If an agent asked for a picture, Rust waits for the layout of that revision, then answers.

The layout runs in the web view, so the web view must keep working when the window is hidden. **This is a risk (R-V2), tested first in A0.1.**

### 7.4 Repository

One repository, because the interface and the core are always released together.

```text
crates/horizon-core/    model, operations, SQLite, kit search, import, export, sync
crates/horizon-mcp/     the small MCP binary
src-tauri/              app shell: windows, commands, tray, socket
src/                    React
  features/             home, editor, kit, document, export, agents
  scene/                SVG components shared by canvas and export
  layout/               worker, ELK, libavoid, defect checker
  ipc/bindings.ts       generated from Rust, never edited
kit/                    pack sources, licence register, build script
benchmarks/             20 reference architectures
e2e/                    WebdriverIO tests
docs/                   guides, issues
```

---

## 8. Data model

Database: `horizon.db` in the app data folder of the system. SQLite in WAL mode, foreign keys on. Schema version in `PRAGMA user_version`. Identifiers are UUIDv7 text.

| Table | Main columns |
|---|---|
| `projects` | `id`, `name`, `folder_path`, `created_at`, `updated_at`, `last_opened_at`, `deleted_at`, `view` (`document` / `both` / `canvas`), `document_width` (percent) |
| `diagrams` | `id`, `project_id`, `title`, `subtitle`, `direction` (`LR` / `TB`), `show_legend`, `revision` |
| `items` | `id`, `diagram_id`, `type` (`component` / `group`). Lets a connection point to either |
| `groups` | `id`, `diagram_id`, `parent_id`, `name`, `asset_id`, `color`, `border` (`solid` / `dashed`), `direction` |
| `components` | `id`, `diagram_id`, `group_id`, `name`, `subtitle`, `asset_id`, `form` (`card` / `icon` / `illustration`), `note`, `pinned_x`, `pinned_y` |
| `connections` | `id`, `diagram_id`, `source_id`, `target_id`, `kind` (`request` / `async` / `two_way` / `relation`), `label` |
| `layouts` | `diagram_id`, `revision`, `diagram` and `geometry` (JSON), for the last 50 revisions: undo brings the places back. Can be deleted at any time |
| `drawings` | `diagram_id`, `marks` (JSON): what a person draws over the diagram. User data |
| `batches` | `id`, `diagram_id`, `revision`, `actor` (`user` / `agent:<name>`), `forward`, `inverse`, `undone`, `created_at` |
| `documents` | `project_id`, `markdown`, `updated_at` |
| `document_versions` | `id`, `project_id`, `markdown`, `actor`, `created_at`. The last 20 |
| `synced_files` | `project_id`, `path`, `synced_hash`, `state`. For linked folders |
| `assets` | `id`, `project_id`, `name`, `aliases`, `mime`, `data_light`, `data_dark`, `source`, `licence`, `sha256` |
| `settings` | `key`, `value` |

The built-in kit is a second, **read-only** file, `kit.db`, built from `kit/` and shipped with the app. Its `assets` table has `key` (stable), `pack`, `category`, `name`, `aliases`, `data_light`, `data_dark`, `background`, `source`, `licence` and `terms_url`. A `renamed` table keeps the old keys, and there is a full-text index.

**Ready for collaboration later:** permanent identifiers, small operations and an author on each batch mean that Release 2 does not need a new data model (`NFR-FLEX-002`).

**Operations:** `add_component`, `update_component`, `remove_component`, `add_group`, `update_group`, `remove_group`, `move_to_group`, `connect`, `update_connection`, `disconnect`, `pin`, `unpin`, `set_diagram`, `relayout`. Agents cannot use `pin`, `unpin` or `relayout`.

---

## 9. MCP server

- **Transport:** stdio. The client starts `horizon-mcp`, which is installed with the app.
- **Link to the app:** Unix socket on macOS and Linux, named pipe on Windows. Only the same user account can open it. No network port.
- **Safety:** tools can write files only in the folder linked to the project. They cannot delete a project.

| Tool | What it does |
|---|---|
| `list_projects` | Lists projects |
| `open_project` | Opens or creates a project, optionally linked to a folder |
| `search_kit` | Finds icons, with several searches in one call |
| `get_diagram` | Returns the diagram as compact text |
| `edit_diagram` | Applies one batch of operations. All or nothing |
| `tidy_diagram` | Lays out again |
| `check_diagram` | Lists problems: layout defects, unknown icons, unconnected components |
| `render_diagram` | Returns a PNG so that the agent can see its work |
| `export_diagram` | Writes PNG, SVG or PDF to the linked folder |
| `get_document`, `update_document` | Reads and writes `arch.md`, whole or by section |
| `import_asset` | Adds an SVG or an image to the project |

Example of a batch. `ref` is a temporary name, valid only inside the call. There are no coordinates.

```json
{
  "project_id": "0193…",
  "operations": [
    { "op": "add_group", "ref": "srv", "name": "Server" },
    { "op": "add_component", "ref": "api", "name": "REST API", "icon": "go", "group": "srv" },
    { "op": "add_component", "ref": "db", "name": "PostgreSQL 16", "icon": "postgresql" },
    { "op": "connect", "from": "api", "to": "db", "label": "SQL" }
  ]
}
```

---

## 10. Non-functional requirements

`PRD.md` §11 applies, except `NFR-REL-002` and `NFR-SEC-002`, `003`, which concern network instances. In addition:

| ID | Category | Requirement |
|---|---|---|
| NFR-APP-001 | Performance | From click to usable Home in ≤ 2 s on a typical developer laptop |
| NFR-APP-002 | Performance | An agent's first call while the app is closed is answered in ≤ 10 s; later calls in ≤ 2 s, layout included |
| NFR-APP-003 | Size | Installer ≤ 60 MB, full kit included. AppImage ≤ 100 MB (D-V11) |
| NFR-APP-004 | Security | Strict content security policy. The web view loads nothing from the network. Only the needed Tauri permissions are enabled |
| NFR-APP-005 | Reliability | After a forced stop, the database opens with every confirmed change |

---

## 11. Success criteria

V0 keeps **SC-001 to SC-006** of `PRD.md` §4.2, and adds:

| ID | Criterion | Target |
|---|---|---|
| SC-V1 | From download to first exported diagram, for someone who has never seen the app | ≤ 10 min median, 5 people |
| SC-V2 | Full flow with the network switched off: install, build, export | Works on the three systems |
| SC-V3 | The team makes its own system design with V0, with no other tool | 1 real project |

---

## 12. Risks

| ID | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R-V1 | Layout quality is not good enough | H / H | L0.1 to L0.3 come first, with an automatic checker. If the target cannot be met, revise it before building the editor |
| R-V2 | The system slows down or stops the web view when the window is hidden, so agents wait | M / H | A0.1 tests it on three systems. Tauri has a setting for this. Plan B: run the same layout code in an engine embedded in Rust |
| R-V3 | The web views of the three systems do not draw the same (WebKit, WebView2, WebKitGTK) | M / M | Own SVG, included fonts, exports made in Rust, tests on the three systems |
| R-V4 | macOS and Windows warn users about an unsigned app | H / M | Q-V1. Until then, clear install instructions |
| R-V5 | We may not include AWS or Google Cloud icons | M / M | Guided import of the official packs (K3.6) |
| R-V6 | Rust is new for part of the team | M / M | Rust is kept in one crate, with small issues and full tests |

---

## 13. Decisions

| ID | Status | Decision | Reason |
|---|---|---|---|
| D-V1 | Team | V0 is an installable desktop app built with Tauri | Works offline, with a local MCP server |
| D-V2 | Team | SQLite is the database | Local, no server, reliable |
| D-V3 | **Proposed** | SQLite holds the data; a linked folder receives `arch.md`, an SVG and a text copy of the diagram | Keeps the database simple and keeps git support |
| D-V4 | **Proposed** | One process owns the data, and the MCP binary passes messages | No double writers, live updates for free |
| D-V5 | **Proposed** | ELK for placement and libavoid for arrows, after a test | Existing engines instead of writing our own |
| D-V6 | **Proposed** | One repository | The interface and the core are always released together |
| D-V7 | **Proposed** | Interface in English only. Text in any language, Arabic included, works inside diagrams | Smaller first release |
| D-V8 | Team | Our code is under the MIT licence | Short, well known, and other teams can use Horizon freely |
| D-V9 | Team | V0 is released without a paid signature, with instructions for the warning of each system | Apple's account costs $99 per year and Windows needs its own certificate. First feedback comes first |
| D-V10 | Team | The identifier of the app is `io.github.the-basee.horizon` | It names the data folder, so it can never change after a release. It follows our GitHub organisation, and needs no domain |
| D-V11 | Team | The AppImage may take 100 MB. The other installers keep 60 MB | An AppImage carries its own web view and system libraries. The first one built took 91 MB, about 13 MB of it Horizon |
| D-V12 | YacineMK | V0 has only a dark theme. The light theme of FR-EDT-007 and FR-EXP-003 comes after it | The design was made and checked for dark only. Exports can have a transparent background, for a light page |

---

## 14. Open questions

| ID | Question | Recommendation | Needed by |
|---|---|---|---|
| Q-V1 | ~~Do we pay for app signing?~~ Answered: not for V0 (D-V9) | Decide again after first feedback | — |
| Q-V2 | ~~Which licence for our code?~~ Answered: MIT (D-V8) | — | — |
| Q-V3 | Automatic updates? | After V0 | After V0 |
| Q-V4 | Which three AI clients do we test? | Claude Code, Cursor and one more used by the team | A5.1 |
| Q-V5 | Which 200 technologies must the kit cover? | Decide in K3.1 | K3.1 |
| Q-V6 | ~~What is the identifier of the app?~~ Answered: `io.github.the-basee.horizon` (D-V10) | — | — |

---

## 15. Phases

| Phase | Result to show | Issues |
|---|---|---|
| **P0 · Foundations and proof** | 20 architectures laid out with zero defects. A closed app answers an agent | `O0.*`, `C0.*`, `L0.*`, `A0.*`, `D0.*` |
| **P1 · From a prompt to a picture** | One prompt gives a diagram, live in the app, exported as PNG and SVG | `C1.*`, `L1.*`, `E1.*`, `K1.*`, `A1.*` |
| **P2 · Editor by hand** | The same diagram built with the keyboard and mouse only | `E2.*`, `L2.*` |
| **P3 · Full kit and import** | 95 % of the checklist found by search. Own icons imported | `K3.*`, `E3.*`, `C3.*` |
| **P4 · Document and export** | `arch.md` and its diagram shown on GitHub. PDF export | `C4.*`, `E4.*`, `A4.*` |
| **P5 · Release** | Version 0.1.0 installed on three systems by people outside the team | `O5.*`, `E5.*`, `A5.*`, `L5.*`, `C5.*` |

The list of issues, with labels, sizes and blockers, is in [`docs/issues/README.md`](docs/issues/README.md).

---

## 16. References

- [Tauri configuration](https://v2.tauri.app/reference/config/), [sidecar binaries](https://v2.tauri.app/develop/sidecar/), [WebDriver tests](https://v2.tauri.app/develop/tests/webdriver/), [macOS signing](https://v2.tauri.app/distribute/sign/macos/)
- [libavoid-js](https://github.com/Aksem/libavoid-js), [elkjs](https://github.com/kieler/elkjs), [ELK options](https://eclipse.dev/elk/reference.html)
- [Official Rust MCP SDK](https://github.com/modelcontextprotocol/rust-sdk), [MCP specification versions](https://modelcontextprotocol.io/specification/versioning)
- Asset terms: `PRD.md` §15
