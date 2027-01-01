# Product decisions

The decisions are kept in the PRDs, with their reasons: [PRD V0 §13](../../PRD-V0.md#13-decisions) and
[PRD §19](../../PRD.md#19-decision-log-product-decisions). This page is the short list a session needs. Only the owner adds or changes one.

## Decided by the team

| ID | Decision |
| --- | --- |
| D-01 | System design builder first. The schema builder comes later, with its own PRD |
| D-02 | For developers, not designers: no arrow or alignment work |
| D-03 | A full kit, and import of the person's own assets |
| D-04 | The MCP server is a core part of the first release |
| D-05 | `arch.md` beside the canvas, in three views |
| D-11 | Self-hosting in Release 1 |
| D-12 | Real-time collaboration in Release 2 |
| D-V8 | Our code is under the MIT licence |
| D-V9 | V0 is released without a paid signature; [install](../../docs/install.md) explains the warnings |
| D-V10 | The identifier of the app is `io.github.the-basee.horizon`. It names the data folder, so it never changes |
| D-V11 | The AppImage may take 100 MB, because it carries its own web view. The other installers keep 60 MB |
| D-V12 | V0 has only a dark theme. The light theme comes after it |
| D-15, D-V1, D-V2 | V0 is an installable desktop app with Tauri and SQLite |

## Proposed, followed until the team says otherwise

| ID | Decision |
| --- | --- |
| D-07 | No AI inside the app; the person's agent works through MCP |
| D-09 | A component moved by hand stays pinned |
| D-V3 | SQLite holds the data; a linked folder receives `arch.md`, an SVG and a JSON copy |
| D-V4 | One process owns the data; the MCP program passes messages |
| D-V5 | ELK places and libavoid routes, to be confirmed by L0.3 |
| D-V6 | One repository |
| D-V7 | Interface in English only |

## Still open

| ID | Question | Needed by |
| --- | --- | --- |
| Q-V4 | The three AI clients we test | A5.1 |
| Q-V5 | The 200 technologies of the kit | K3.1 |

An issue that needs an open answer stops and asks.

## Kept ready for later

Nothing of Release 1 or 2 is built in V0. Three choices keep them possible: permanent identifiers, small operations instead of whole
diagrams, and an author on each batch. Do not remove them to simplify.
