# Domain rules

What Horizon promises, in one place. `crates/horizon-core` implements the rules as tested functions; the interface and the MCP server
only show and pass on. Source: [PRD V0](../../PRD-V0.md) and [PRD](../../PRD.md), whose requirement IDs are given. Numbers in **bold** are
fixed. A rule that is not here or in the issue is a question for the owner.

## Who it is for

- Developers, not designers. Nobody is asked for a path, an anchor, an arrow position or a spacing (FR-EDT-003, D-02).
- There is no AI inside the app, and no key or account. The person's own agent works through MCP (D-07).

## The diagram

- A **project** has one diagram in the V0 interface and one document. The database already allows several diagrams.
- A **component** has a name, an icon, an optional subtitle and note, and a form: `card`, `icon` or `illustration`.
- A **group** has a name, an optional icon, a palette colour and a border (`solid` or `dashed`). Groups hold components and groups. A group
  can never contain itself.
- A **connection** joins two items, each a component or a group. Both ends can be the same component, and a pair can have several.

| Kind | Meaning | Look |
| --- | --- | --- |
| `request` (default) | one side calls the other and waits | solid, one head |
| `async` | event, message, background job | dashed, one head |
| `two_way` | both sides send | solid, two heads |
| `relation` | linked, no data flow | thin, no head |

- Kinds are never told apart by colour alone. Colours are palette names in the data, never hex values.
- Two components may have the same name (E-08). Identifiers are UUIDv7 text and never change.
- Limits: title and name **80** characters, subtitle **120**, label **60**, note **500**; **500** operations in a batch; **500** components.
- Deleting a group keeps its members and removes the frame. "Delete with content" is a separate action (E-14).

## Changing it

- Every change is a **batch of operations**, from the interface or an agent, through the same Rust function (rule 2 of the architecture).
- A batch is applied completely or not at all, is saved at once, raises `revision` by one, and is undone in one step (FR-MCP-004, FR-DAT-002).
- The 14 operations: `add_component`, `update_component`, `remove_component`, `add_group`, `update_group`, `remove_group`,
  `move_to_group`, `connect`, `update_connection`, `disconnect`, `pin`, `unpin`, `set_diagram`, `relayout`.
- Agents do not have `pin`, `unpin` or `relayout`. Only `pin` takes a position. No operation takes a size or an arrow path.
- A `ref` is a name that lives inside one batch. It is never saved.
- Undo covers everything, the agent's changes included (FR-EDT-006). Each batch records its author: `user` or `agent:<name>`.
- The person and an agent at the same time: changes to different items are both kept; for the same item the person wins and the agent is
  told (E-09).

## Layout

These five rules are the exam of the product (FR-LAY-002). A diagram that breaks one is a defect.

1. Components never overlap.
2. A group box contains all its members and nothing else.
3. An arrow never crosses a component it is not connected to.
4. A label never overlaps a component, another label or a group title, and is never cut.
5. Arrows on the same side of a component are spaced apart.

- The layout is computed for a revision, from the diagram and the places it had before. It can be deleted at any time: the next one then
  places everything again, so an unpinned component can be elsewhere. Only a pin is sure, and only pins go to another computer.
- Same input, same output.
- A component moved by hand is **pinned**: it stays there, whatever the agent or the layout does, until it is unpinned (FR-LAY-004,
  FR-MCP-007). If pins make a rule impossible, the pins stay and the conflict is shown (FR-LAY-009).
- Adding one item moves the others as little as possible (FR-LAY-005). **Tidy up** lays out everything again and keeps the pins.
- Direction: `LR` or `TB`, for the diagram, and optionally inside one group.
- If the layout fails, the previous picture stays. Never an empty canvas.

## Kit and import

- Search accepts other names and small typing errors: `pg`, `postgres` and `postgresql` find PostgreSQL (FR-KIT-002).
- An unknown icon is an error with the closest matches. A logo is never guessed silently (FR-MCP-005). The person is offered a generic
  component with that name.
- Every asset records its source and its licence. We do not ship an asset whose terms do not allow it (PRD §15).
- An icon renamed or removed in a later version still shows in old projects (E-12).
- Import: SVG, PNG, JPG, WebP, at most **5 MB** each, with no limit on their number. An SVG is cleaned before it is saved or shown
  (FR-IMP-004). An invalid file is refused with its reason.

## Document and linked folder

- `arch.md` is standard Markdown. The app never rewrites it without an action of the person; the generated Components table changes only
  its marked section (FR-DOC-005, FR-DOC-007). It is made again when the person asks, or at each change of the diagram when they chose so.
- A link to a component is `[name](#c-<id>)`. Horizon follows it to the canvas; on GitHub it goes nowhere, and does no harm.
- After a new name, a link says the new one only if it said exactly the old one.
- A linked folder receives `arch.md`, `horizon/diagram.svg`, `horizon/diagram.json`, and the imported images in use in `horizon/assets/`.
  Nothing else is written. The same diagram always gives the same file, so git shows small changes.
- The icons of an official cloud pack are never copied to the folder: their terms may not allow it. The diagram keeps their keys, and on a
  computer without the pack, the canvas says which one to import. An agent is told to keep them.
- `diagram.svg` is only written, while the project is open: the interface draws it. The other files follow in the background too.
- A file changed outside is loaded. If both sides changed, the app asks which to keep and saves a copy of the other (FR-DAT-005).
- A damaged file, or one with the conflict marks of git, is never overwritten (E-10).
- A folder belongs to one project, and one computer writes in it. **Two computers on one shared disk are not supported in V0**: each
  would answer the other's writes. Share the project with git, and open the folder on the other computer.
- Horizon never changes `.gitattributes`. To hide the picture in the diff of a pull request, the person adds this line to it:

  ```text
  horizon/diagram.svg linguist-generated=true
  ```

## Export

- PNG (1×, 2×, 3×), SVG and PDF, light or dark, transparent or solid, whole diagram or selection, and copy as image in one action.
- A file holds its icons and fonts. Nothing is loaded from the network (FR-EXP-004). What is on the canvas is what is exported.
- An icon that is missing is named before the export and after a copy, and never stops them (E-11).

## Agents

- An agent describes; Horizon draws. No position, size or arrow path. It may choose the palette colour of a group, and never has to
  (FR-MCP-003).
- An agent can write only in the folder linked to the project, and cannot delete a project.
- Its changes appear in the open app within **2 s** (FR-MCP-006). A closed app starts by itself and answers within **10 s** (NFR-APP-002).

## The app

- After installation everything works with no network, and the app makes no request (FR-APP-002). No tracking.
- Text in any language works in a diagram, Arabic and right-to-left included (E-06). The interface is in English.
- The window comes back with its size and place, and the app opens on the project that was open, or on Home when it is gone.
- A deleted project stays in the trash for **30** days. Before a database upgrade, a copy is made (FR-DAT-003).
- Speed: **40** components and **60** connections laid out in **1 s**; kit search in **100 ms**; PNG at 2× in **3 s**; start in **2 s**.
  Installer at most **60 MB**, and **100 MB** for the AppImage. Measured by `node scripts/perf.mjs` ([perf](../../perf/README.md)).
- Over **100** components the canvas proposes to split the diagram (E-07).
