# The layout engine

**Status: proposed on 2026-12-30, waiting for the team** (D-V5). It follows the rule of L0.3: the simplest option with zero defects.

**ELK alone places the components, the groups, the arrows and the labels.** libavoid is not used for a whole diagram. It is not in
`package.json`; L2.2 adds it back if the pins need it, which the test below suggests.

## The options, on the 20 benchmarks

Measured with Node 24 on a Mac with the checker of `src/layout/check/`. ELK places the boxes in
every option; only in option 2 does it not keep space for the labels.

| Option | Direction | Files with zero defects | Defects by type | Crossings | Labels on another arrow | Time p50 / max | Size added, minified (gzip) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1. ELK alone | LR | **20 / 20** | none | 270 | 0 | 13 / 168 ms | 1.6 MB (476 kB) |
| 1. ELK alone | TB | 15 / 20 | 5 arrows through a group title | 270 | 0 | 14 / 163 ms | |
| 2. ELK, then libavoid | LR | 1 / 20 | 169 `LABEL_OVERLAP`, 34 `ROUTE_THROUGH_COMPONENT`, 5 `ROUTE_TOO_CLOSE` | 323 | 80 | 14 / 8106 ms | 2.2 MB (676 kB) |
| 2. ELK, then libavoid | TB | 4 / 20 | 54 `LABEL_OVERLAP`, 37 `ROUTE_THROUGH_COMPONENT`, 4 `ROUTE_TOO_CLOSE` | 317 | 61 | 15 / 1878 ms | |
| 3. Option 2 with our labels | LR | 11 / 20 | 21 `ROUTE_THROUGH_COMPONENT`, 10 `ROUTE_TOO_CLOSE`, 9 `LABEL_OVERLAP`, 2 `ROUTES_ON_TOP` | 346 | 14 | 23 / 7896 ms | 2.2 MB (676 kB) |
| 3. Option 2 with our labels | TB | 10 / 20 | 25 `ROUTE_THROUGH_COMPONENT`, 6 `ROUTE_TOO_CLOSE`, 5 `LABEL_OVERLAP`, 2 `ROUTES_ON_TOP` | 356 | 13 | 24 / 4475 ms | |
| **Option 1 with our correction** (`src/layout/engine.ts`) | LR | **20 / 20** | none | 270 | 0 | 14 / 165 ms | 1.6 MB (476 kB) |
| **Option 1 with our correction** | TB | **20 / 20** | none | 270 | 0 | 13 / 155 ms | |

- **The defects of option 1** have one cause: from top to bottom, an arrow enters a group through its top side, where the title is. The
  engine then places that diagram again with the members of the group to the right of the title.
- **Crowded sides.** The checker finds arrows that lie on each other, not arrows that only end close together (layout rule 5): in
  `l3-microservices-bus` some ended 3 px apart. The engine now lets a card grow until its arrows are 10 px apart. The tests ask for 8.
- **The defects of options 2 and 3** come from arrows that libavoid routes again. It does not know the space ELK kept for the labels, and
  it goes through a component when an arrow has no way out within its margins. In options 2 and 3 the arrows start and end where ELK put
  them. We also tried libavoid's own pins in the middle of each side: fewer arrows through components, more on top of each other. With
  our labels, 12 files (LR) and 15 (TB) of the 17 we could run that way had no defect.
- libavoid was tried with the settings of the issue and these two ways to attach the arrows, without more tuning. A better result is
  possible; option 1 does not need it.
- **More than the 20 files:** the 20 files do not show everything. An option of ELK (`LAST_SEPARATE`) passed all of them, and failed on
  a third of the random diagrams, so the tests keep 100 random ones. In the final version, 1,240 random diagrams (up to 29 components and
  5 groups, nested or not, empty groups, loops, long, Arabic and Chinese texts) had no defect. The slowest took 186 ms, with four runs at
  once.

| | From left to right | From top to bottom |
| --- | --- | --- |
| 1. ELK alone | ![ELK alone](layout-engine/elk-lr.webp) | ![ELK alone](layout-engine/elk-tb.webp) |
| 2. ELK, then libavoid | ![With libavoid](layout-engine/avoid-lr.webp) | ![With libavoid](layout-engine/avoid-tb.webp) |
| 3. With our labels | ![With our labels](layout-engine/labels-lr.webp) | ![With our labels](layout-engine/labels-tb.webp) |
| **Corrected option 1** | ![Corrected](layout-engine/final-lr.webp) | ![Corrected](layout-engine/final-tb.webp) |

Defects are outlined in red. The drawing is only for this comparison: the real one is E1.1.

## Pins and stability, on 5 diagrams

ELK cannot keep a component at a given place. In the pin test, three components were moved by 80 pixels or more and fixed, then libavoid
routed every arrow again and our code placed the labels. In the stability test, one component was added beside the most connected one, and
ELK placed everything again.

| Diagram | Defects with 3 pins | Time to route | Components that moved more than 8 px | Median / longest move |
| --- | --- | --- | --- | --- |
| `s2-serverless` | 0 | 8 ms | 7 of 7 | 124 / 124 px |
| `s3-mobile-backend` | 0 | 3 ms | 4 of 8 | 10 / 160 px |
| `m2-online-store` | 1 `LABEL_OVERLAP` | 9 ms | 13 of 15 | 190 / 509 px |
| `m7-clinic-arabic` | 0 | 1 ms | 6 of 11 | 123 / 128 px |
| `m9-kubernetes` | 0 | 10 ms | 19 of 19 | 202 / 247 px |

- **Pins (L2.2) need a router that accepts fixed places.** libavoid was the candidate: fast, and nearly clean on these five.
  L2.2 uses our own `src/layout/router.ts` instead: it knows the labels, and has no defect on the 20 with every component pinned,
  nor on these five with three pins (`pnpm bench --pins`).
- **A new full layout is not stable.** L2.1 places a new component by itself (`src/layout/incremental.ts`).
- **The interactive options of ELK do not help.** L2.1 tried them on the 20 diagrams in both directions, with 40 % more components: with
  semi-interactive crossing minimization the result was identical, with interactive layers the components moved further, and with
  interactive crossing minimization ELK refused 32 of 40 (nested groups). A whole layout is only laid over the old one.

## In the app

| | macOS | Windows, Linux |
| --- | --- | --- |
| ELK in a worker of the built app, with its content policy | works. 18 of 20 layouts are identical to Node, the 2 others within 1 pixel | **not tested** |
| libavoid in a worker of the built app | works with the policy we have (`'wasm-unsafe-eval'`) | **not tested** |

- Text widths can differ by a fraction of a pixel between systems, so a geometry is not always the same on two of them. On one system, the
  same diagram always gives the same geometry.
- `libavoid.wasm` is not in the `exports` of its package: an import by the package name fails in Vite.
- ELK runs in its own worker, from the file `elk-worker.min.js` of the package, copied to the app without a change. The page starts
  it, and not our worker: on Windows, a worker that another worker starts does not find its file. Our code sends it
  its messages (`src/layout/elk.ts`), so no code of ELK is bundled with ours. Its licence is EPL-2.0: O5.4 adds the notices.

## Where the engine differs from the proposed way of L1.1

- Positions are whole pixels, not on the 8 px grid: ELK routes the arrows, and moving a box afterwards would bend them. The grid comes
  with the pins (L2.2).
- `tokens.json` has no value for the space around arrows and labels, the widths where a title or a label breaks, the icon of a group, or
  the size of the `icon` and `illustration` forms. They are constants in `engine.ts` and `measure.ts`, to move there once the design has
  them.
- A change during a layout waits for the end of that layout, whose result is dropped. Starting a worker again would take longer.
- Items without a connection are in the last column (or row) of the diagram or of their group, beside the last connected ones.
- A group with another direction than what is around it is a graph of its own (L2.3): ELK places it alone, then as one box in the graph
  around it. `SEPARATE_CHILDREN` was not needed for this. The arrows that go into it are drawn by `router.ts`, once everything has its place.
- The checker also runs in the app, after a small change: with a defect, the diagram is placed whole.
