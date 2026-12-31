# PRD — Horizon: System Design Builder for Developers

| Field | Value |
|---|---|
| Product | **Horizon** (working name, taken from the project folder; final name open: Q-01) |
| Document status | **DRAFT v0.3, for team review** |
| Owner | Product lead: TBD · Tech lead: TBD |
| Approvers | Whole team (sign-off table in §20) |
| Created / updated | 2026-12-30 |
| Platform | **V0: installable desktop app** for macOS, Windows and Linux. Release 1 adds self-hosting: the same interface in a browser, on a local network or a server. Mobile may come later |
| Context | Open-source tool, born from our own struggle to produce system design diagrams during hackathons |
| Related docs | This PRD is the **what and why**, and it is technology-neutral. The **how** (frameworks, layout engine, storage, packaging) is in [`PRD-V0.md`](PRD-V0.md) for the desktop app. The work is split in [`docs/issues/`](docs/issues/README.md). |

**How to read this document**

- Requirement IDs are stable and are never renumbered:
  - `US-#` user story
  - `FR-<AREA>-###` functional requirement
  - `NFR-<CAT>-###` non-functional requirement
  - `SC-###` success criterion
  - `AC-…` acceptance criterion
  - `E-##` edge case
  - `NG-##` non-goal
  - `Q-##` open question
  - `D-##` product decision
  - `R-##` risk
- Priority uses **MoSCoW**: `[M]` Must, `[S]` Should, `[C]` Could, `[W]` Won't (this time). `[R2]` marks a requirement planned for the **second release**. Everything else is for the first release. Functional requirements use **EARS** syntax and acceptance criteria use **Given/When/Then**.
- `[NEEDS CLARIFICATION: …]` marks open items. Agents must stop and ask; they must not guess.
- In §19, each decision is marked **Team** (the team asked for it) or **Proposed** (a drafting choice that needs the team's approval).
- Numeric targets are proposals until the team signs off.

---

## 1. Change history

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 2026-12-30 | Team + Claude | First full draft |
| 0.2 | 2026-12-30 | Team + Claude | Self-hosting on a computer, a local network or a server is in the first release (D-11, new §8.9). Real-time collaboration is the second release (D-12, new §8.10). Web application for desktop screens, mobile later (D-13). Q-02 withdrawn, Q-04 resolved |
| 0.3 | 2026-12-30 | Team + Claude | The first thing we build is **V0, a desktop app** with Tauri and SQLite (D-15), described in `PRD-V0.md`. Self-hosting stays in Release 1, collaboration in Release 2 |

---

## 2. Summary (press-release style)

> **[Launch day]:** Horizon is a free, open-source system design builder for developers who are not designers.
>
> A developer, or their AI coding agent, says **what** the system contains and **what talks to what**. Horizon does the rest:
> 1. Finds the right icon from a complete kit: cloud services, databases, frameworks, AI providers, generic components, illustrations.
> 2. Places every component and group.
> 3. Routes every arrow and places every label, with no overlaps and no manual adjusting.
> 4. Keeps an `arch.md` document side by side with the diagram.
> 5. Exports a clean image, SVG or PDF, ready for the slides and the README.
>
> Any AI agent that supports MCP can build and edit the diagram. The developer keeps full control and can change anything by hand.
>
> It runs in the browser from the developer's own computer, or from one machine that the whole team opens over the local network. In the second release, the team edits the same diagram together, live.

---

## 3. Problem and context

### 3.1 Problem statement

In a hackathon, the jury expects a system design diagram. The team has to produce it in the last hours, when time is shortest. Today's options each fail in a different way:

- **Excalidraw** is too manual: every box, arrow and alignment is done by hand.
- **Figma** is made for designers. Developers lose time on design decisions they do not want to make.
- In both, **one change breaks the layout**: adding a service means moving boxes and re-drawing arrows.
- **Icons are scattered.** Each logo is searched on the web, downloaded, resized and recoloured.

Developers want to describe the architecture and get a clean diagram, without adjusting arrow directions, spacing or colours.

### 3.2 Evidence

Facts were checked on 2026-12-30 on the vendors' own pages (§23).

| Fact | Status |
|---|---|
| The team struggles to produce its system design in hackathons with Excalidraw and Figma | REPORTED (team experience) |
| Eraser is the closest product: document and canvas side by side, architecture diagrams, icons, AI | VERIFIED |
| Eraser Free: **3 files, 3 AI credits, no custom icons**. The next plan costs $45 per member per month billed annually, or $60 monthly | VERIFIED |
| Eraser Free already includes PDF, PNG, SVG and Markdown export. Eraser also has an MCP server | VERIFIED |
| draw.io and Excalidraw both publish an official MCP server | VERIFIED |
| In the team's Eraser screenshot, texts overlap under `apps/web`, a label is cut off (`POST /trigge…`), and arrows run across groups and titles | OBSERVED (one diagram) |
| How often other hackathon teams have the same problem | **NOT MEASURED** (Q-08) |

### 3.3 What this means for us

- **MCP and export are not enough to be different.** Competitors have both. They are the entry ticket.
- Our reasons to exist are:
  1. **Layout that needs no fixing**, measured on a public benchmark (SC-003).
  2. **A complete kit with free, unlimited custom icons.**
  3. **Free and open source, with no file limit and no AI credits.** The user's own AI agent does the AI work.
  4. **Files that live in the project's repository**, next to the code they describe.
  5. **Self-hosted.** The team owns its data, and it works on a local network without the internet. It then grows into a collaboration platform (second release).

---

## 4. Goals and success metrics

### 4.1 Product goals

- **G1:** Let a developer produce a presentable system design in minutes, with **no design skill**.
- **G2:** Remove manual layout work: placement, spacing, arrow routing, label positions, colours.
- **G3:** Offer **one kit** that covers what developers put in a system design, extendable by import.
- **G4:** Make AI agents **first-class users**: everything needed to build a diagram is available through MCP.
- **G5:** Keep the diagram and the architecture document (`arch.md`) together and consistent.
- **G6:** Let a team host Horizon itself, then **work together in real time** (second release).

### 4.2 Success criteria (first release)

| ID | Criterion | Target | How measured |
|---|---|---|---|
| SC-001 | Time for a first-time user to build and export a given 10-component diagram by hand | **≤ 5 min median** | Timed test with 5 developers who have never used it |
| SC-002 | Time from one prompt to an agent to an exported diagram of the same system | **≤ 2 min median** | 10 timed runs with one named agent |
| SC-003 | Layout defects on the benchmark set: overlapping components, arrows crossing unrelated components, overlapping or cut labels | **0** | Automated check on 20 reference architectures, each up to 40 components and 60 connections |
| SC-004 | Manual arrow or label adjustments needed in the SC-001 test | **0** | Observation during the test |
| SC-005 | Kit coverage: technologies found by search with a correct icon | **≥ 95 %** | A checklist of 200 technologies, agreed before the kit is built (Q-05) |
| SC-006 | Exported files look the same as the canvas, on a machine without our fonts or a network | **100 %** of the benchmark set | Automated visual comparison |
| SC-007 | The team uses Horizon, and no other diagram tool, in a real hackathon | **1 hackathon** | Team retrospective |

**Second release**

| ID | Criterion | Target | How measured |
|---|---|---|---|
| SC-008 | Time for one person's change to appear for the others | **≤ 500 ms** on a local network | Automated test with 5 people on one diagram |
| SC-009 | Changes lost when several people edit together, including after a lost connection | **0** | Automated test with simultaneous edits and disconnections |

### 4.3 Post-launch metrics (informative)

- Number of public repositories that contain a Horizon diagram.
- Icon packs and kit additions contributed by the community.
- Technologies searched but not found, reported voluntarily through issues. There is no hidden tracking (NFR-PRIV-001).

---

## 5. Non-goals (Won't, this time)

| ID | Non-goal | Why |
|---|---|---|
| NG-01 | **Schema builder**: database schemas, migration scripts, seeding scripts for many languages and frameworks | Planned later (§20.3). The team decided to focus on the system design builder first |
| NG-02 | General whiteboard: sticky notes, brainstorming, placing every component by hand | Excalidraw does this well. It pulls the product back to manual work. Drawing and writing **over** a diagram is in (D-16) |
| NG-03 | General design tool: pixel-level styling, custom fonts, free-form vector editing | Our users are not designers |
| NG-04 | Our own hosted AI, chat panel or AI credits | The user's agent already does this through MCP. Avoids keys, cost and limits |
| NG-05 | Real-time multi-user editing **in the first release** | It is the main subject of the second release (§8.10). The first release allows one editor at a time per project (FR-HST-006) |
| NG-06 | User accounts and roles **in the first release**; billing in any release | Accounts come with collaboration (FR-COL-005). Until then, an access password protects an instance (FR-HST-003) |
| NG-07 | Generating infrastructure or deploying from the diagram | Different product |
| NG-08 | Other diagram types: sequence, BPMN, UML class, Gantt | Focus. Existing text-based tools cover them |
| NG-09 | Mobile application or mobile editing | Diagrams are built on a computer screen. Possible in the future (§20.3) |

---

## 6. Users and stakeholders

| Persona | Context | Primary needs | Surface |
|---|---|---|---|
| **P1 Hackathon developer** | Little time, tired, no design skill | A clean diagram fast; right icons; export for slides | Editor, or their AI agent |
| **P2 AI coding agent** (acting for P1 or P3) | Knows the codebase; cannot judge pixel positions | Clear commands, no coordinates, useful errors, a picture of the result | MCP |
| **P3 Project developer / maintainer** | Documents a real project over time | Diagram and `arch.md` in the repository, readable changes, easy updates | Editor, MCP, git |
| **P4 Reader** (jury, teammate, new contributor) | Sees only the result | Understands the system in seconds | Exported image, README, `arch.md` |
| **P5 Contributor** | Wants to add icons or fix the kit | Simple pack format, clear licence rules | Repository |
| **P6 Host** (usually one member of the team) | Runs Horizon for the others, on a laptop, a local network or a server | Simple setup, safe defaults, easy backup | Command line, settings |

**Third parties whose rules apply:** owners of logos and cloud icons (AWS, Microsoft, Google, CNCF and others). See §15.

---

## 7. User stories (prioritized, each independently testable)

| ID | Priority | Story | Independent test |
|---|---|---|---|
| US-1 | P1 [M] | As a **developer**, I want to add components by typing their name, so that I never search the web for a logo. | Type `postg`, press Enter: a PostgreSQL component with its logo appears, already placed. |
| US-2 | P1 [M] | As a **developer**, I want to connect two components and have the arrow drawn for me, so that I never adjust arrows. | Connect API to PostgreSQL. The arrow avoids other components and its label is readable. |
| US-3 | P1 [M] | As a **developer**, I want the layout to stay clean when I add, move or delete something, so that changes are cheap. | Add a component between two others in a 20-component diagram: no overlap and no manual fix. |
| US-4 | P1 [M] | As a **developer**, I want to group components (server, cloud, region, external services), so that the structure is clear. | Select 4 components, group them, name the group. It gets a title, an icon and a colour. |
| US-5 | P1 [M] | As a **developer**, I want to ask my AI agent to build the system design, so that I get a full diagram from one prompt. | Prompt an MCP-capable agent with a stack description. A complete diagram opens in the editor. |
| US-6 | P1 [M] | As a **developer**, I want to correct by hand what the agent made, and the reverse, so that I stay in control. | Move a component by hand, then ask the agent to add another. The moved component stays in place. |
| US-7 | P1 [M] | As a **developer**, I want to import my own icons, illustrations and images, so that custom or missing technologies look right. | Drop an SVG file on the editor. It becomes a searchable icon and can be used on a component. |
| US-8 | P1 [M] | As a **developer**, I want to export or copy the diagram as an image, SVG or PDF, so that I can put it in slides and the README. | Copy as PNG, paste into a slide. Export SVG, open it on another computer: same look. |
| US-9 | P1 [M] | As a **developer**, I want to write `arch.md` next to the diagram, so that the explanation and the picture stay together. | Switch between Document, Both and Canvas. Edit text: `arch.md` in the project changes. |
| US-10 | P2 [S] | As a **maintainer**, I want readable changes in git, so that an architecture change can be reviewed like code. | Add one component: the diff shows only that component and its connections. |
| US-11 | P2 [S] | As a **developer**, I want to start from a template, so that I do not face an empty canvas. | Open "RAG application", rename two components, export. |
| US-12 | P2 [S] | As a **developer**, I want to import a Mermaid flowchart, so that I can reuse what I or my agent already wrote. | Paste a Mermaid flowchart with subgraphs: components, groups and connections are created. |
| US-13 | P2 [S] | As a **developer**, I want `arch.md` and the diagram to point to each other, so that a reader can move between them. | Click a component's name in the document: it is highlighted on the canvas. |
| US-14 | P3 [C] | As a **contributor**, I want to publish an icon pack, so that others can use it. | Create a pack in a folder, share it, install it in another project. |
| US-15 | P1 [M] | As a **host**, I want to run Horizon on one machine and let my team open it in their browser over the local network, so that nobody else installs anything. | Start it on one laptop. A second laptop on the same network, with no internet, opens a project with the address and the password. |
| US-16 | [R2] | As a **team**, we want to edit the same diagram and `arch.md` at the same time, so that we work together instead of waiting for each other. | Two people add components at the same time. Both see both changes, and nothing is lost. |
| US-17 | [R2] | As a **team member**, I want to see who is here and what they are working on, so that we do not disturb each other. | Open the same diagram on two computers: each shows the other's name, cursor and selection. |
| US-18 | [R2] | As a **host**, I want to invite people as editor or viewer, so that I control who can change what. | A viewer opens the diagram and cannot change it, in the editor or through MCP. |

---

## 8. Functional requirements

Areas:

- `EDT` editor
- `LAY` automatic layout and arrows
- `KIT` built-in kit
- `IMP` import
- `DOC` architecture document
- `EXP` export
- `MCP` AI agents
- `PRJ` project files
- `HST` self-hosting
- `COL` real-time collaboration (second release)

### 8.1 Editor (EDT)

- **FR-EDT-001 [M]** The editor shall let the user add a component by typing part of its name and choosing from ranked results, using only the keyboard if they want.
- **FR-EDT-002 [M]** Each component shall have a name, an icon and an optional subtitle (for example `Redis 7` / `Pub/Sub bus`). Two display forms are available: **card** (icon beside the text, in a box) and **icon** (large icon, text below).
- **FR-EDT-003 [M]** The editor shall let the user connect two components, or a component and a group, by dragging or by keyboard. The user sets **source, target, optional label and kind**. The user is never asked for a path, an anchor point or an arrow position.
- **FR-EDT-004 [M]** Connections shall have a small set of kinds, each with its own ready-made look:

  | Kind | Meaning | Look |
  |---|---|---|
  | `request` (default) | One side calls the other and waits | Solid line, one arrow |
  | `async` | Event, message or background job | Dashed line, one arrow |
  | `two-way` | Both sides send, e.g. WebSocket | Solid line, two arrows |
  | `relation` | Linked, with no data flow | Thin line, no arrow |

- **FR-EDT-005 [M]** The editor shall let the user group components. Groups can contain groups. A group has a name, an optional icon and a colour chosen automatically, which can be changed.
- **FR-EDT-006 [M]** The editor shall offer undo and redo for every change, including changes made by an agent.
- **FR-EDT-007 [M]** The editor shall offer light and dark themes. Colours come from a fixed palette that stays readable in both.
- **FR-EDT-008 [M]** The diagram shall support a title and an optional subtitle.
- **FR-EDT-009 [M]** The editor shall support selecting several items, copy and paste, duplicate, delete, zoom, and fit to screen.
- **FR-EDT-010 [S]** The editor shall offer a **quick text entry**. Example: typing `api > postgres: SQL` creates the missing components and the labelled connection.
- **FR-EDT-011 [S]** The editor shall offer starter templates: web app with API and database, microservices, event-driven, RAG application, mobile app with backend, and serverless.
- **FR-EDT-012 [S]** The editor shall offer an automatic legend that lists only the connection kinds in use.
- **FR-EDT-013 [C]** The editor shall let the user add a short text note attached to a component or group.

### 8.2 Automatic layout and arrows (LAY)

This area is the core of the product. If it fails, the product has no reason to exist.

- **FR-LAY-001 [M]** WHEN a component, group or connection is added, changed or removed, the system shall place it and route the affected arrows automatically.
- **FR-LAY-002 [M]** The layout shall respect these rules:
  - components never overlap;
  - group boxes contain all their members and nothing else;
  - arrows never cross a component they are not connected to;
  - labels never overlap a component, another label or a group title, and are never cut;
  - arrows sharing a side of a component are spaced apart.
- **FR-LAY-003 [M]** The system shall choose arrow sides, bends and spacing itself. It shall keep the number of arrow crossings low.
- **FR-LAY-004 [M]** WHEN the user moves a component, the system shall keep it where the user put it (**pinned**), re-route its arrows, and show that it is pinned. The user can unpin it.
- **FR-LAY-005 [M]** WHEN one item is added, the rest of the diagram shall stay stable: the system moves only what it must to respect FR-LAY-002.
- **FR-LAY-006 [M]** The editor shall offer a **Tidy up** action that lays out the whole diagram again. It keeps pinned components in place, and offers a separate option to release them.
- **FR-LAY-007 [M]** The user shall be able to choose the main direction, left to right or top to bottom, for the whole diagram.
- **FR-LAY-008 [S]** The user shall be able to choose the direction inside one group.
- **FR-LAY-009 [M]** IF pinned components make a rule in FR-LAY-002 impossible, THEN the system shall keep the pins, mark the conflict on the canvas and offer to fix it.

### 8.3 Built-in kit (KIT)

"Every possible asset" cannot be tested, so completeness is defined by an agreed checklist (SC-005) and by easy import for the rest (§8.4).

- **FR-KIT-001 [M]** The kit shall contain these packs:

  | Pack | Content |
  |---|---|
  | **Generic components** | User, browser, mobile app, server, service, worker, API, API gateway, load balancer, CDN, DNS, firewall, database, cache, queue, topic, object storage, file, scheduler, email, SMS, webhook, AI model, vector store, IoT device |
  | **Technologies** | Languages, frameworks, databases, message brokers, AI providers and tools, authentication, payments, monitoring, CI/CD, containers, developer platforms |
  | **Clouds** | AWS, Microsoft Azure, Google Cloud, Kubernetes, subject to §15 |
  | **Interface icons** | A general-purpose line icon set for everything else |
  | **Groups** | Ready-made styles: application, server, cloud, region, private network, external services, trust boundary |
  | **Illustrations** | People, devices, buildings and places, in one consistent style |

- **FR-KIT-002 [M]** Search shall accept common other names and small typing errors. Examples: `postgres`, `pg` and `postgresql` give PostgreSQL; `k8s` gives Kubernetes.
- **FR-KIT-003 [M]** Every icon shall be readable in both light and dark themes.
- **FR-KIT-004 [M]** Icons with different original sizes and margins shall look the same size on the canvas.
- **FR-KIT-005 [M]** Every asset shall record its source and its licence or terms of use. The user can see them.
- **FR-KIT-006 [M]** WHEN a search finds nothing, the editor shall offer a generic component with that name and a shortcut to import an icon.
- **FR-KIT-007 [M]** The kit shall work without a network connection.
- **FR-KIT-008 [S]** The user shall be able to browse the kit by pack and category, and see recently used assets first.

### 8.4 Import (IMP)

- **FR-IMP-001 [M]** The user shall be able to import SVG, PNG, JPG and WebP files by drag and drop, paste or file picker.
- **FR-IMP-002 [M]** An imported asset shall be saved in the project, get a name and optional other names, and appear in search like a built-in one, both in the editor and through MCP.
- **FR-IMP-003 [M]** The number of imported assets shall not be limited.
- **FR-IMP-004 [M]** WHEN an SVG is imported, the system shall remove scripts, event handlers and links to outside resources before saving or showing it.
- **FR-IMP-005 [M]** IF a file is invalid, unsupported or larger than 5 MB, THEN the system shall reject it and say why.
- **FR-IMP-006 [M]** The user shall be able to use an imported asset as a component icon, as a group icon, or as a free illustration on the canvas.
- **FR-IMP-007 [S]** The user shall be able to import many icons at once from a folder or a ZIP file. Names come from the file names.
- **FR-IMP-008 [S]** The system shall import Mermaid flowcharts: nodes, subgraphs, connections and labels. It shall list anything it could not convert.
- **FR-IMP-009 [C]** The system shall import and share icon packs: a folder with assets, names and licence information.
- **FR-IMP-010 [C]** The system shall import Excalidraw and draw.io files, with the same report of what was not converted.

### 8.5 Architecture document (DOC)

- **FR-DOC-001 [M]** The editor shall offer three views: **Document**, **Both** (side by side) and **Canvas**.
- **FR-DOC-002 [M]** The document shall be a standard Markdown file named `arch.md`, saved in the project. It stays readable in any Markdown viewer.
- **FR-DOC-003 [M]** The document editor shall support headings, bold and italic, lists, checklists, tables, links, quotes and code blocks.
- **FR-DOC-004 [M]** WHEN a project has no `arch.md`, the system shall offer to create one from a short outline:
  1. Overview
  2. Goals and non-goals
  3. Components
  4. Main flows
  5. Data
  6. Security
  7. Decisions
- **FR-DOC-005 [M]** WHEN a project already has an `arch.md`, the system shall open it and never overwrite it without the user's action.
- **FR-DOC-006 [M]** The document shall be able to show the current diagram as an image that also appears on GitHub. The image is refreshed when the diagram is saved.
- **FR-DOC-007 [S]** The system shall be able to generate and refresh the **Components** table from the diagram: name, technology, group, connections. It changes only this marked section, never the user's own text.
- **FR-DOC-008 [S]** WHEN the user clicks a linked component in the document, the canvas shall highlight it. The canvas can also open the component's section in the document.
- **FR-DOC-009 [S]** WHEN the document links to a component that is no longer in the diagram, the system shall show a warning.

### 8.6 Export (EXP)

- **FR-EXP-001 [M]** The system shall export the diagram as **PNG** (1×, 2×, 3×), **SVG** and **PDF**.
- **FR-EXP-002 [M]** The user shall be able to **copy the diagram as an image** to the clipboard in one action.
- **FR-EXP-003 [M]** Export options shall include light or dark theme, and transparent or solid background. The current theme is the default.
- **FR-EXP-004 [M]** Exported files shall be self-contained: icons and fonts are included and nothing is loaded from the network.
- **FR-EXP-005 [M]** The user shall be able to export the whole diagram or only the selected items.
- **FR-EXP-006 [S]** The system shall export to Mermaid text, for places that only accept text. It says what is lost: icons and positions.
- **FR-EXP-007 [S]** The system shall export `arch.md` and its diagram together as one PDF.
- **FR-EXP-008 [C]** The system shall export to Excalidraw, draw.io and PowerPoint as editable shapes.
- **FR-EXP-009 [C]** The user shall be able to export from the command line, so that CI can refresh images.

### 8.7 AI agents (MCP)

**Principle:** the agent describes the system and Horizon draws it. Agents are poor at choosing coordinates, so they are never asked for any.

- **FR-MCP-001 [M]** The system shall provide an MCP server that works with any client following the current MCP specification.
- **FR-MCP-002 [M]** Through MCP, an agent shall be able to:

  | Ability | Notes |
  |---|---|
  | Search the kit | Includes imported assets |
  | Read the diagram | Components, groups, connections, as compact text |
  | Create and edit | Many changes in one call; add, update, remove, group, connect |
  | Tidy up | Same as FR-LAY-006 |
  | Check the diagram | Conflicts, missing icons, unconnected components |
  | See the diagram | Returns an image, so the agent can check its own work |
  | Export | All formats in FR-EXP-001 |
  | Read and write `arch.md` | Whole document or one section |

- **FR-MCP-003 [M]** Agents shall never have to give positions, sizes, colours or arrow paths.
- **FR-MCP-004 [M]** A group of changes sent in one call shall be applied completely or not at all, and shall be undone in one step.
- **FR-MCP-005 [M]** IF an agent asks for an unknown icon or component, THEN the answer shall name the problem and suggest the closest matches. The system never guesses a logo silently.
- **FR-MCP-006 [M]** WHILE the editor is open, changes made by an agent shall appear within 2 s, without a reload.
- **FR-MCP-007 [M]** Agent changes shall respect pinned components (FR-LAY-004).
- **FR-MCP-008 [M]** The MCP server shall read and write only inside the projects that the user opened to it.
- **FR-MCP-009 [M]** Setup in an MCP client shall need one command or one block of configuration to paste. On the user's own computer, no account or key is needed. For an instance on a network, the configuration includes an access token created by that instance (FR-HST-007).
- **FR-MCP-010 [S]** The system shall ship ready-made agent instructions for two common tasks: "draw this codebase's architecture" and "update the diagram and `arch.md` after this change".
- **FR-MCP-011 [S]** The editor shall highlight what the agent just changed.

### 8.8 Project files (PRJ)

- **FR-PRJ-001 [M]** A project shall be a normal folder that contains `arch.md`, the diagram and the imported assets. It can be placed inside an existing code repository.
- **FR-PRJ-002 [M]** The diagram shall be saved as readable text. The same diagram always produces the same file.
- **FR-PRJ-003 [M]** The system shall save changes automatically and never leave a half-written file.
- **FR-PRJ-004 [M]** WHEN a project file changes outside the editor (git, another editor, an agent), the editor shall load the change. IF both sides changed the same item, THEN it shall ask which version to keep.
- **FR-PRJ-005 [M]** The diagram file shall record its format version. Newer releases open older files.
- **FR-PRJ-006 [S]** A project shall be able to contain several diagrams, for example an overview and one detail per service.
- **FR-PRJ-007** *Replaced by FR-COL-008 (read-only link), since a network instance can now serve the link.*

### 8.9 Self-hosting (HST)

An **instance** is one running copy of Horizon. It is the same product everywhere: only who can reach it changes.

- **FR-HST-001 [M]** The system shall run as a web application in three situations, with the same features: on the user's own computer, on a machine in a local network, and on a server reachable from the internet. Other people need only a browser.
- **FR-HST-002 [M]** By default, an instance shall be reachable only from the computer it runs on. Opening it to a network is an explicit choice by the host. The system then shows the address to share.
- **FR-HST-003 [M]** WHILE an instance is reachable from a network, the system shall require an access password. It shall refuse to open to the network without one.
- **FR-HST-004 [M]** The host shall be able to start an instance with one command, on a computer or on a server.
- **FR-HST-005 [M]** An instance on a local network shall work with **no internet connection**.
- **FR-HST-006 [M]** WHILE one person edits a project on a shared instance, others shall see it read-only, with changes appearing as they are made. They can ask to take over editing. No unsaved work is lost in the change. *(The second release replaces this with FR-COL-001.)*
- **FR-HST-007 [M]** An agent shall be able to use a network instance through MCP with an access token. The host can create and cancel tokens.
- **FR-HST-008 [M]** The user shall be able to download a project from an instance as a normal folder (FR-PRJ-001), and to upload one, so that it can be committed to git.
- **FR-HST-009 [S]** The host shall be able to back up and move an instance by copying one folder.

### 8.10 Real-time collaboration (COL), second release

- **FR-COL-001 [R2]** Several people shall be able to edit the same diagram at the same time. Each change appears for everyone within the time in SC-008.
- **FR-COL-002 [R2]** Several people shall be able to edit `arch.md` at the same time, including inside the same paragraph.
- **FR-COL-003 [R2]** The editor shall show who is present, with their name, cursor and current selection.
- **FR-COL-004 [R2]** Everyone shall see **the same layout**. A change by one person shall not move items that another person is dragging.
- **FR-COL-005 [R2]** The system shall offer user accounts stored on the instance, with the roles **owner**, **editor** and **viewer** for each project. No outside service is needed to sign in.
- **FR-COL-006 [R2]** WHEN a person loses the connection, the editor shall let them continue, and combine their changes when the connection returns.
- **FR-COL-007 [R2]** Undo shall cancel only the person's own changes.
- **FR-COL-008 [R2]** The owner shall be able to create and cancel a read-only link to a diagram.
- **FR-COL-009 [R2]** An agent shall appear as a participant, named after the person it works for, with at most that person's rights.
- **FR-COL-010 [R2]** The system shall keep a version history, with author and time, and let an editor restore a version.
- **FR-COL-011 [R2]** People shall be able to comment on a component, a connection or a passage of `arch.md`, and mark the comment as resolved.

---

## 9. Acceptance criteria (key, Given/When/Then)

- **AC-EDT-001.1:** **Given** an empty diagram, **when** the user types `postg` and presses Enter, **then** a PostgreSQL component with its logo is placed on the canvas and selected.
- **AC-EDT-010.1:** **Given** a diagram with a component `API`, **when** the user enters `api > postgres: SQL`, **then** `API` is reused, PostgreSQL is created, and a connection labelled `SQL` joins them.
- **AC-LAY-002.1:** **Given** the 20 benchmark architectures, **when** each is laid out with no manual change, **then** the automated check reports zero defects (SC-003).
- **AC-LAY-004.1:** **Given** a component moved by the user, **when** another component is added next to it or Tidy up runs, **then** the moved component keeps its position and all arrows still respect FR-LAY-002.
- **AC-LAY-005.1:** **Given** a 20-component diagram with free space beside component X, **when** a component connected to X is added, **then** no existing component moves.
- **AC-KIT-002.1:** **Given** the kit, **when** the user searches `k8s`, **then** Kubernetes is the first result.
- **AC-IMP-004.1:** **Given** an SVG file that contains a script and an outside image link, **when** it is imported, **then** the saved file contains neither, nothing is executed, and no network request is made.
- **AC-DOC-005.1:** **Given** a repository with an existing `arch.md`, **when** the project is opened and closed without edits, **then** the file is unchanged, byte for byte.
- **AC-DOC-007.1:** **Given** user text above and below the generated Components table, **when** the table is refreshed, **then** only the table changes.
- **AC-EXP-004.1:** **Given** an exported SVG, **when** it is opened in a browser on another computer with no network, **then** all icons and texts appear as on the canvas.
- **AC-MCP-002.1:** **Given** an MCP-capable agent and an empty project, **when** the user asks for "a Next.js app, a Go API, PostgreSQL, Redis pub/sub and a Python worker calling an LLM", **then**:
  - all named components exist with their correct icons;
  - every connection has a source and a target;
  - the layout check reports zero defects;
  - the agent sent no coordinates.
- **AC-MCP-004.1:** **Given** a call with 10 changes where the 7th is invalid, **when** it is sent, **then** the diagram is unchanged and the error names the 7th change and its reason.
- **AC-MCP-008.1:** **Given** a request to write to a path outside the opened projects, including through `..` or a symbolic link, **when** it is received, **then** it is refused and nothing is written.
- **AC-PRJ-002.1:** **Given** a saved diagram, **when** it is opened and saved again with no change, **then** the file is identical.
- **AC-HST-002.1:** **Given** an instance started with default settings, **when** another computer on the same network tries to open it, **then** the connection is refused.
- **AC-HST-003.1:** **Given** an instance opened to the network, **when** someone calls it without the password or a valid token, in the browser or through MCP, **then** no project name or content is returned.
- **AC-HST-006.1:** **Given** person A is editing a project, **when** person B opens it, **then** B sees A's changes live and cannot edit. **When** B takes over, **then** A's last change is saved and A becomes read-only.
- **AC-COL-001.1 [R2]:** **Given** two people on one diagram, **when** each adds a component at the same moment, **then** both see both components, in the same positions.
- **AC-COL-006.1 [R2]:** **Given** a person who lost the connection and added 3 components, **when** the connection returns, **then** their components and everyone else's changes are all present.
- **AC-COL-009.1 [R2]:** **Given** a viewer's agent, **when** it tries to change the diagram, **then** the change is refused with a clear reason.

---

## 10. Edge cases and error handling

| ID | Situation | Required behaviour |
|---|---|---|
| E-01 | Many connections to one component (e.g. 15 services to one database) | Arrows are spaced or merged into a shared line. Each label stays readable. |
| E-02 | Circular connections (A to B to C to A) | Laid out normally. No failure, no endless loop. |
| E-03 | A component connected to itself | Drawn as a small loop beside the component. |
| E-04 | Several connections between the same two components | Drawn as separate parallel arrows, each with its own label. |
| E-05 | Very long names or labels | Wrapped, then shortened with `…`. The full text stays visible on hover and in the file. |
| E-06 | Arabic or other right-to-left text in a name or label | Displayed and exported correctly. |
| E-07 | More than 100 components | Still usable. The editor suggests splitting into several diagrams. |
| E-08 | Two components with the same name | Allowed. Agents receive a unique identifier for each. |
| E-09 | An agent and the user edit at the same time | Changes to different items are both kept. For the same item, the user's change wins and the agent is told. |
| E-10 | The diagram file is damaged or has git conflict markers | Open read-only from the last valid state, show the line with the error, never overwrite the file. |
| E-11 | An imported asset file is missing | Show a placeholder with its name. Export warns before continuing. |
| E-12 | A kit icon is renamed or removed in a new release | Old names keep working. Removed icons already used in a project still display. |
| E-13 | The browser refuses clipboard access | Offer the file download instead and explain why. |
| E-14 | A group is deleted | Ask nothing. Keep its members and remove only the frame. "Delete with content" is a separate action. |
| E-15 | The image is too large to export at 3× | Say so and offer 2× or SVG. |
| E-16 | The editing person closes the laptop or loses the network on a shared instance | Editing is released after a short delay, so that others are not blocked. On return, unsaved changes are offered back, never silently dropped. |
| E-17 | The host machine stops or sleeps | Everyone sees "instance unreachable". Work since the last save is kept in the browser and sent again on return. |
| E-18 | [R2] One person deletes a component that another is editing | The deletion applies. The other person is told and can restore it. |

---

## 11. Non-functional requirements (ISO/IEC 25010:2023 categories)

| ID | Category | Requirement |
|---|---|---|
| NFR-PERF-001 | Performance | Full layout of 40 components and 60 connections in ≤ 1 s on a typical developer laptop. |
| NFR-PERF-002 | Performance | Moving, zooming and panning stay smooth (≥ 50 frames/s) with 100 components. |
| NFR-PERF-003 | Performance | Kit search shows results in ≤ 100 ms. |
| NFR-PERF-004 | Performance | PNG export at 2× in ≤ 3 s for 40 components. |
| NFR-REL-001 | Reliability | A crash or a closed tab loses at most the last 2 s of work. |
| NFR-REL-002 | Reliability | Editing, kit, layout, MCP and export work **with no internet connection** once installed. Hackathon Wi-Fi is not reliable. |
| NFR-SEC-001 | Security | Imported files are untrusted. They are cleaned on import (FR-IMP-004) and can never run code, in the editor or in an export. |
| NFR-SEC-002 | Security | An instance accepts connections only from the same computer until the host opens it to a network. It always refuses requests coming from other websites. |
| NFR-PRIV-001 | Security / Privacy | No diagram, document or usage data leaves the instance unless a user sends it. No tracking by default. |
| NFR-SEC-003 | Security | On a network instance, repeated wrong passwords are slowed down. Passwords and tokens are never stored in readable form or written to logs. An instance on the internet must use HTTPS, and the setup guide explains how. |
| NFR-COMP-001 | Compatibility | Web application for desktop-size screens, in current versions of Chrome, Edge, Firefox and Safari. An instance runs on macOS, Windows and Linux. |
| NFR-COMP-002 | Compatibility | MCP is tested with at least three clients (list: Q-06). |
| NFR-INT-001 | Interaction | From install to first component on the canvas in ≤ 2 min, with one command. |
| NFR-INT-002 | Interaction | All main actions work with the keyboard. Shortcuts are visible in the interface. |
| NFR-INT-003 | Interaction | WCAG 2.2 AA contrast in both themes. Connection kinds are never shown by colour alone. |
| NFR-MAINT-001 | Maintainability | Every Must requirement is covered by an automated test or a release-checklist step (§21). |
| NFR-MAINT-002 | Maintainability | Editor, MCP and export use the same diagram rules. A diagram looks the same whichever way it was made. |
| NFR-FLEX-001 | Flexibility | A new icon pack can be added without changing the application. |
| NFR-FLEX-002 | Flexibility | **Ready for collaboration from the first release:** every change is a small, separate operation on an item with a permanent identifier, never a replacement of the whole diagram. The second release must not require a new file format or a rewrite of the editor. |
| NFR-FLEX-003 | Flexibility | Diagram rules and layout do not depend on the desktop interface, so that a mobile version stays possible. |
| NFR-LIC-001 | Licensing | The project uses an open-source licence (Q-03). Each dependency and each asset is checked against it before it is added. |

---

## 12. Key entities (data)

What the system keeps track of. Exact fields belong in the technical document.

| Entity | What it represents |
|---|---|
| **Project** | A folder with an `arch.md`, one or more diagrams and imported assets |
| **Diagram** | A title, a theme, a main direction, and its components, groups and connections |
| **Component** | One part of the system: name, subtitle, icon, display form, group, pinned position if any |
| **Group** | A named frame around components or other groups: icon, colour, direction |
| **Connection** | A link from a source to a target: kind and label. Its path is computed, not stored as a user choice |
| **Asset** | An icon, logo or illustration: name, other names, category, source, licence |
| **Pack** | A set of assets that is delivered together |
| **Document** | The `arch.md` file and its links to components |
| **Template** | A ready-made diagram, with an optional document outline |
| **Instance** | One running copy of Horizon: its projects, who can reach it, its password and tokens |
| **Access token** | Lets one agent use a network instance. Can be cancelled |
| **User** [R2] | A person with an account on an instance and a role in each project |
| **Version** [R2] | A saved state of a project, with author and time |
| **Comment** [R2] | A discussion attached to an item or a passage |

---

## 13. UX surfaces

| Surface | Users | Main screens |
|---|---|---|
| Editor | P1, P3 | Start (new, open, template) · Document / Both / Canvas · Add component search · Kit browser · Component and connection details · Import · Export |
| MCP | P2 | No screen. The abilities in FR-MCP-002, plus an image of the result |
| Exported files | P4 | PNG, SVG, PDF, `arch.md` on GitHub |
| Repository and docs | P5 | Install guide, MCP setup per client, pack format, licence rules |
| Hosting | P6 | Start command, network address and password, access tokens, backup |
| Collaboration [R2] | P1, P3, P6 | Participants, invitations and roles, comments, version history |

**Sketch of the Both view**

```text
┌───────────────────────────────────────────────────────────────────────┐
│ my-project           [ Document | Both | Canvas ]     Tidy up  Export │
├──────────────────────────────┬────────────────────────────────────────┤
│ # Architecture               │  ┌ Client ─┐     ┌ Server ──────────┐  │
│                              │  │ Next.js ├────►│ REST API         │  │
│ ## Overview                  │  └─────────┘HTTPS│   │ SQL          │  │
│ The web app calls the API... │                  │   ▼              │  │
│                              │                  │ PostgreSQL       │  │
│ ## Components                │                  └──────────────────┘  │
│ | Name | Technology | ...    │                                        │
│                              │  Add component:  postg▏                │
│                              │   ▸ PostgreSQL     ▸ PostGIS           │
└──────────────────────────────┴────────────────────────────────────────┘
```

Clickable prototype before building: Q-07.

---

## 14. Solution concept (non-technical summary)

1. **Describe.** The developer types component names and connects them, or asks an AI agent to do it.
2. **Draw.** Horizon picks the icons, places everything and routes the arrows.
3. **Adjust.** The developer moves or renames what they want. Horizon keeps those choices and tidies around them.
4. **Explain.** `arch.md` sits beside the diagram, written by the developer or the agent.
5. **Share.** Export an image for the slides, commit the folder with the code, or let the team open the instance in their browser.
6. **Work together** (second release). Everyone, agents included, edits the same diagram live.

The editor, the AI agent and the export all work on **the same diagram file with the same layout rules**. There is no separate "AI diagram" and "manual diagram".

---

## 15. Third-party assets and cost constraint

**Asset terms.** Logos and cloud icons belong to their owners. What we found on 2026-12-30:

| Source | What the owner says | Consequence |
|---|---|---|
| **AWS Architecture Icons** | Customers and partners may use them to create architecture diagrams. The page does not settle whether we may include the files in our product | Must be clarified before bundling (Q-05) |
| **Azure icons** | Permitted in architecture diagrams, training materials and documentation. They may be copied, distributed and displayed only for that use | Looks compatible with our use. Show the terms to the user |
| **Google Cloud icons** | Offered for diagrams and technical documentation. No detailed terms found on the page | Must be clarified before bundling (Q-05) |
| **CNCF / Kubernetes artwork** | Subject to a trademark policy | Follow the policy |
| **Simple Icons** (brand logos) | The project is CC0, but individual logos may have their own licence | Check and record the licence for each logo |
| **Lucide** (interface icons) | ISC licence | Can be bundled with its notice |

Rules:

- No asset enters the kit without a recorded source and licence (FR-KIT-005).
- IF an owner's terms do not allow bundling, THEN Horizon offers a guided import: the user downloads the official pack and imports it in one step (FR-IMP-007).
- Vendor logos are not redrawn or altered beyond what their terms allow. This limits recolouring for FR-KIT-003: use the owner's own light and dark versions, or place the logo on a neutral background.

**C-01 (cost constraint, proposed):** using Horizon is free, with no account on an outside service, no credit card and no paid service. The only possible costs are the user's own AI agent and, if the team chooses one, its own server.

---

## 16. Assumptions, dependencies and constraints

**Assumptions**

- **A-01:** At least one person per team can run one command in a terminal. The others need only a browser.
- **A-02:** Most target users already have an AI agent that supports MCP. Those who do not can still do everything in the editor.
- **A-03:** An automatic layout can meet SC-003 at the stated size. **This is the biggest unknown** and is tested first (§20, P0).
- **A-04:** Up to 40 components covers a typical hackathon system design.

**Dependencies**

- Asset owners' terms (§15).
- The MCP specification and its clients, which change often.
- Open-source libraries, to be listed with their licences in the technical document.

**Constraints**

- **C-01:** Free to use, no outside account (§15).
- **C-02:** The first release contains only the system design builder (NG-01).
- **C-03:** Self-hosted: no feature may depend on a service run by us or by a third party.

---

## 17. Risks

| ID | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R-01 | Automatic layout is not good enough, and users go back to moving arrows by hand | H / H | Test it first on the benchmark, before building the editor. Compare several existing layout engines. If SC-003 cannot be met, reduce the size target before adding features |
| R-02 | Stability (FR-LAY-005) and clean layout (FR-LAY-002) conflict | M / H | Clean rules win; move as little as possible; pins and Tidy up give the user control |
| R-03 | An icon owner does not allow bundling | M / M | Guided import of the official pack; generic icons always available |
| R-04 | "All possible assets" never ends and delays the release | H / M | Fixed checklist of 200 technologies (SC-005). Everything else is covered by import and community packs |
| R-05 | Existing tools (Eraser, draw.io, Excalidraw) already have MCP, and improve faster than we do | M / H | Focus on the reasons in §3.3. Compare on the same benchmark before each release |
| R-06 | Agents produce wrong or messy diagrams | M / M | No coordinates, clear errors, image feedback, a diagram check, one-step undo |
| R-07 | Malicious SVG files | M / H | Cleaning on import; tested with a set of known attacks |
| R-08 | The scope grows towards the schema builder too early | M / M | NG-01. Next phase starts only after SC-007 |
| R-09 | Real-time collaboration forces a rewrite of the first release | M / H | NFR-FLEX-002 from the start. During P0, check with a small test that the chosen diagram format can combine simultaneous changes |
| R-10 | An instance opened to a network exposes private diagrams | M / H | Closed by default, password required, tokens that can be cancelled, HTTPS on the internet (FR-HST-002, FR-HST-003, NFR-SEC-003) |
| R-11 | Automatic layout moves things while several people edit, which is confusing | M / M | FR-LAY-005 and FR-COL-004. Tested with real people before the second release |

---

## 18. Open questions

| ID | Question | Recommendation | Owner | Due |
|---|---|---|---|---|
| Q-01 | Final product name, repository and domain? | Keep "Horizon" as the working name; check that it is available before launch | Team | Before launch |
| Q-02 | ~~Team size, roles and target date?~~ → **withdrawn**: not needed in this PRD | — | — | — |
| Q-03 | ~~Which open-source licence?~~ Answered: MIT | — | Team | Done |
| Q-04 | ~~On the user's computer or hosted?~~ → **resolved: both**, self-hosted, including on a local network (D-11) | — | — | — |
| Q-05 | Which 200 technologies are on the coverage checklist, and may we bundle the AWS and Google Cloud icons? | Start from the stacks used in the team's last hackathons; ask the owners or read the full terms | Kit owner | Before P2 |
| Q-06 | Which AI clients must work on day one? | The three the team uses most | Team | Before P1 |
| Q-07 | Clickable prototype first, or build directly? | Build directly after the layout test: the hard part is layout, not screens | Design + frontend | After P0 |
| Q-08 | Do other hackathon teams have the same problem? | Ask 5 teams how they made their last diagram, and how long it took | Product | During P0 |
| Q-09 | Will we also run a public instance ourselves, for people who do not want to host? | Not before the second release: it needs accounts first, and brings cost and responsibility for other people's data | Team | Before the second release |

---

## 19. Decision log (product decisions)

| ID | Date | Status | Decision | Rationale |
|---|---|---|---|---|
| D-01 | 2026-12-30 | Team | First release: system design builder only. Schema builder, migrations and seeding come later | Focus |
| D-02 | 2026-12-30 | Team | The product is for developers, not designers. Users do not adjust arrows or other design details | The main reason the project exists |
| D-03 | 2026-12-30 | Team | A full kit of icons, assets and illustrations, plus import of the user's own | No more searching for logos |
| D-04 | 2026-12-30 | Team | An MCP server for AI agents is a core part of the first release | Makes building a diagram fast |
| D-05 | 2026-12-30 | Team | An `arch.md` document beside the canvas, with Document / Both / Canvas views | Seen in Eraser; keeps explanation and picture together |
| D-06 | 2026-12-30 | Replaced by D-11 | ~~Works on local files; no account and no server~~. Still true: a project is a normal folder that fits in git | — |
| D-07 | 2026-12-30 | **Proposed** | No built-in AI; the user's own agent does the work through MCP | No keys, cost or credits to manage |
| D-08 | 2026-12-30 | Replaced by D-12 | ~~No real-time collaboration in the first release~~ | — |
| D-09 | 2026-12-30 | **Proposed** | A component moved by the user stays pinned | Automatic layout must never undo a human choice |
| D-10 | 2026-12-30 | **Proposed** | The PRD stays technology-neutral | Technology can change without reopening product requirements |
| D-11 | 2026-12-30 | Team | Self-hosted, both ways: on one's own computer, or shared from a machine on a local network or a server | Teams own their data, and it leads to a collaboration platform |
| D-12 | 2026-12-30 | Team | Real-time collaboration is the subject of the **second release** | Horizon becomes a collaboration platform |
| D-13 | 2026-12-30 | Changed by D-15 | ~~A web application, for desktop screens now~~. Still true: mobile is possible in the future | — |
| D-14 | 2026-12-30 | **Proposed** | First release on a network: one shared password and one editor at a time. Accounts and roles arrive with collaboration | Safe sharing without building accounts twice |
| D-15 | 2026-12-30 | Team | **V0 is an installable desktop app**, built with Tauri and SQLite | Works offline, with a local MCP server |
| D-16 | 2026-12-31 | Team | A person can draw, add arrows and write over a diagram ([#118](https://github.com/The-Basee/horizon/issues/118)) | The canvas looked too static. The layout still places the components |

---

## 20. Milestones and launch readiness

### 20.0 V0: desktop app

Built first, for one person and their agent. It contains the builder: editor, layout, kit, import, `arch.md`, export and a local MCP server. Scope, tech stack and phases: [`PRD-V0.md`](PRD-V0.md). **Where the two documents differ, `PRD-V0.md` wins for V0.** It delivers phases P0 to P3 and P5 below. What remains for Release 1 is mainly P4, self-hosting.

### 20.1 First release

| Phase | Exit criterion | Requirements covered |
|---|---|---|
| **P0 Layout proof** | The 20 benchmark architectures and the automated defect check exist. One layout approach meets SC-003, or the target is revised. The diagram format passes the collaboration test (R-09) | FR-LAY-001..003, NFR-FLEX-002 |
| **P1 Vertical slice** | One prompt to an agent gives a clean diagram, visible in the editor, saved to a file and exported as PNG and SVG, with a small kit | US-5, FR-PRJ-001..003, FR-MCP-001..005, FR-EXP-001, FR-EXP-004 |
| **P2 Editor and kit** | A diagram can be built fully by hand. Kit coverage reaches SC-005. Import works | US-1..4, US-6..7, FR-EDT, FR-KIT, FR-IMP-001..006 |
| **P3 Document** | Document / Both / Canvas views; `arch.md` created, edited and shown correctly on GitHub | US-8..9, FR-DOC-001..006 |
| **P4 Hosting** | A second computer opens a project over a local network with no internet, and an agent uses it with a token | US-15, FR-HST-001..008, NFR-SEC-002..003 |
| **P5 Polish** | Templates, Mermaid import, linked components, agent instructions | US-10..13, `[S]` items |
| **P6 Release** | SC-001 to SC-006 met. Install tested on three operating systems | All `[M]` |

If time is short, P0 + P1 already form a usable tool for the next hackathon.

**Launch-readiness checklist**

- [ ] Benchmark check passes with zero defects.
- [ ] Install tested on a clean macOS, Windows and Linux computer.
- [ ] MCP setup tested in each client listed in Q-06.
- [ ] Full flow tested with the network switched off.
- [ ] Instance shared between two computers on a local network with no internet.
- [ ] Default instance confirmed unreachable from another computer.
- [ ] Every asset has a recorded source and licence.
- [ ] Malicious SVG tests pass.
- [ ] README contains a diagram made with Horizon.
- [ ] Open-source licence and contribution guide published.

### 20.2 Second release: collaboration platform

| Phase | Exit criterion | Requirements covered |
|---|---|---|
| **P7 Accounts and roles** | People are invited to a project as owner, editor or viewer | US-18, FR-COL-005, FR-COL-008 |
| **P8 Live editing** | Five people and one agent edit a diagram and `arch.md` together. SC-008 and SC-009 met | US-16..17, FR-COL-001..004, FR-COL-006..007, FR-COL-009 |
| **P9 Teamwork** | Comments and version history work | FR-COL-010..011 |

### 20.3 Later (not in this PRD)

1. **Schema builder:** design a database schema visually, and generate migration and seeding scripts for several languages and frameworks. It gets its own PRD and should reuse the canvas, layout, project folder and MCP server.
2. **Mobile** version. Viewing and commenting first, then editing if it is useful.
3. Community directory of icon packs and templates.

**Sign-off**

| Name | Role | Approved (date) |
|---|---|---|
| | Product | |
| | Tech lead | |
| | Editor / layout | |
| | MCP | |
| | Kit / design | |

---

## 21. Traceability

Each `[M]` requirement is covered by at least one automated test or one step in the launch-readiness checklist. Tests name the requirement ID they cover. The 20 benchmark architectures are stored in the repository, so that anyone can repeat SC-003 and compare Horizon with other tools.

---

## 22. Glossary

| Term | Meaning |
|---|---|
| `arch.md` | The Markdown file that explains the project's architecture |
| Benchmark set | 20 reference architectures used to measure layout quality |
| EARS | Easy Approach to Requirements Syntax: WHEN / WHILE / IF–THEN / WHERE sentence patterns |
| Kit | All the assets delivered with Horizon |
| Instance | One running copy of Horizon, on a computer or a server |
| Layout | The automatic placement of components, groups, arrows and labels |
| MCP | Model Context Protocol: an open standard that lets AI agents use external tools |
| Mermaid | A text language for diagrams, displayed by GitHub |
| MoSCoW | Must / Should / Could / Won't priorities |
| Pack | A set of assets delivered together |
| Pinned | A component that the user placed by hand, and that the layout does not move |
| RAG | Retrieval-augmented generation: an AI model answers using documents found by a search |
| Self-hosted | Run by the users on their own machine, not by us |

---

## 23. References

All pages consulted on 2026-12-30.

- Eraser: [pricing](https://www.eraser.io/pricing), [MCP server](https://docs.eraser.io/mcp.md)
- draw.io: [official MCP server](https://github.com/jgraph/drawio-mcp)
- Excalidraw: [official MCP server](https://github.com/excalidraw/excalidraw-mcp)
- MCP: [specification versions](https://modelcontextprotocol.io/specification/versioning)
- Asset terms: [AWS](https://aws.amazon.com/architecture/icons/), [Azure](https://learn.microsoft.com/en-us/azure/architecture/icons/), [Google Cloud](https://cloud.google.com/icons), [CNCF](https://github.com/cncf/artwork), [Simple Icons disclaimer](https://github.com/simple-icons/simple-icons/blob/develop/DISCLAIMER.md), [Lucide licence](https://github.com/lucide-icons/lucide/blob/main/LICENSE)
