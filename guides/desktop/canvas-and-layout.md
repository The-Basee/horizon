# Canvas and layout

```text
diagram (from Rust) ─► src/layout/ worker ─► geometry ─► src/scene/ (SVG) ─► canvas
                                                │                         └► export in Rust
                                                └► saved with its revision
```

| Folder | Does | Never does |
| --- | --- | --- |
| `src/layout/` | computes positions, arrows and label places | draws, or changes the diagram |
| `src/scene/` | draws a diagram and its geometry as SVG | computes a position |
| `src/features/editor/` | zoom, selection, dragging, connecting, through React Flow | keeps positions of its own |

## `src/scene/`: one drawing for the canvas and the export

- Components return SVG elements only: no HTML, no CSS class, no hook. The export draws the same SVG without a browser.
- Colours are final values from `src/scene/theme.ts`, which takes them from `docs/design/tokens.json`: CSS variables do not exist in
  the exported file.
- One `<text>` for each line, at the place given by the geometry. Fonts: Inter and Noto Sans Arabic, shipped with the app.
- A right-to-left text is put between two Unicode marks (U+2067 and U+2069), not under `direction="rtl"`: the marks need no change of
  `text-anchor`. `usvg` loses letters when one text needs two fonts, so the export needs Inter and Noto Sans Arabic in one file (C1.4).
- `SceneFile` is the whole file, over a plain background, the night sky (`sky.tsx`) or nothing. Copy and export (`src/features/export/`) send its
  text to Rust, which makes the file or the image of the clipboard: no picture goes back through the interface.
- Icons are `<image>` with a data URI, so an icon can never run code. Arrow heads are paths, not `<marker>`.
- Ids inside the SVG start with a prefix given by the caller, so that two pictures on a page do not mix.
- The title (over the diagram) and the legend (under it, only the kinds in use) are not in the geometry of the layout, so they never move an
  item. `drawnPicture` measures the title, and `wholeBounds` is the space of everything, for the canvas and for a file.
- Every text passes 4.5:1 on what is behind it: `contrast.test.ts` checks the saved pictures.
- The drawing of each benchmark is saved in `benchmarks/pictures/`: a change of `src/scene/` shows there
  ([how to update them](../../benchmarks/README.md#pictures)).

## `src/layout/`: computed, in a worker

- Runs in a Web Worker, never in the interface thread, and in Node for the tests.
- Same input, same output: items sorted by id, fixed seed, no clock, no randomness. The input is the diagram and its last places.
- A small change stays close to the last places (`incremental.ts`): new arrows only, then a free place near what is connected
  (`nearby.ts`), then neighbours pushed by the missing distance (`room.ts`). The checker looks at each result. With a defect, a change
  of more than 30 % of the items (and more than 3), another direction or `relayout`, ELK places everything again.
- Rust keeps the last 50 layouts, so undo brings back the exact places.
- Every result carries its revision. A result for an old revision is thrown away.
- A failure or a timeout keeps the previous geometry and is shown. Never an empty canvas.
- A change here is measured on the 20 diagrams of `benchmarks/` before and after. Zero defects is the target
  ([domain-rules](../general/domain-rules.md#layout)).
- ELK (`elkjs`) places a whole diagram, its arrows and its labels: [decision](../../docs/decisions/layout-engine.md), proposed to the
  team. ELK cannot keep a component at a place: `pins.ts` puts back what the person placed, and `router.ts` draws the arrows around it.
  The engine is used unmodified, as a separate file: its licence asks for it.
- `pnpm bench` lays out the 20 diagrams in both directions and fails on a defect. `pnpm bench m9` runs one, and `pnpm bench --changes`
  makes the 30 small changes of `benchmarks/changes/`. `pnpm bench --pins` moves three components of five diagrams by hand.

## React Flow

- Import `@xyflow/react/style.css`. Our node and edge types draw `src/scene/`, and are declared outside components.
- Positions come from the geometry through one pure function. A drag ends in a batch, not in local state: it pins what
  was dragged, and all that a dragged group holds. The others stay close to where they were, and move away if needed.
  One component dropped in another group is not pinned: the person chose the group. A component that changes its group
  loses its pin (in Rust), unless the same batch pins it again.
- `Shift+P` and "Keep in place" in the panel pin and unpin (`canvas/arrange.ts`). `P` alone is the pencil.
- A drag step that takes more than 12 ms draws the arrows as simple lines until the drop.
- **Tidy up** (`Shift+T`, `src/features/editor/tidy/`) starts again from nothing (`relayout`), around what is pinned. "Tidy up and unpin
  all" releases the pins too. One that is asked for during another one waits for it. `T` alone is the text.
- After a change, when the arrows cross at least 8 times and twice as much as in a whole layout, the canvas proposes Tidy up, once
  (`tidy/use-proposal.ts`). The whole layout is computed in a worker of its own, and never shown by itself.
- After a new direction, of the diagram or of a group, the pins stay and the canvas asks: "Keep pins" or "Unpin all".
- A group without a direction has the one of the diagram, also inside a group that has its own (`directionIn` in `src/layout/tree.ts`).
- When pins leave something on top of something else, `src/layout/pin-conflicts.ts` finds it, and the canvas outlines it
  and offers "Fix" (moves the fewest pins) and "Unpin". The pins never move by themselves.
- A name that is cut is shown in full while the pointer or the focus is on its item (`canvas/full-text.tsx`), by the canvas only: the export is
  the picture.
- Groups are flat nodes behind the others: positions are already absolute, so `parentId` is not used.
- React Flow does not add, delete or connect by itself. Each of these is a batch.
- With Select, a drag on the empty canvas draws a selection box (`canvas/selection-box.tsx`). It takes each component it touches, a group
  only when it holds all of it, and no arrow. Shift adds to the selection. With Cmd/Ctrl the box can start on a group or a component.
- The board moves with the hand (`H`), Space held, the middle button or the wheel.
- What is dragged goes to the innermost group under the pointer (`src/features/editor/groups/new-groups.ts`), and with the arrow keys to the one
  under its middle. Groups are at most 5 levels deep in the editor: the core does not refuse a deeper file.

## Quick entry

- `src/features/editor/quick-entry/`: `api > postgres: SQL` in the bar of the tools, key `Q`. `parse.ts` reads the text or says where its problem is,
  and `plan.ts` turns it into one batch. Both are pure.
- A name is reused when an item has it, then when a component has its icon. With `Group / name`, only an item of that group or of no group is reused.
- The label is for every connection of its line.

## Drawing over a diagram

- What a person draws (`src/features/editor/draw/`) is a layer over the diagram, with places of its own. The layout never reads or moves it.
- It is saved whole with `save_drawing`, in the table `drawings`: it is not a batch, so it has its own undo, and agents and `diagram.json` do not have it.
- `src/scene/mark-shape.tsx` draws a mark, for the canvas and for the export.
- An arrow from one component or group to another is not a drawing: it becomes a connection (`connect`), and the layout routes it. This is the only way to link by hand. Any other arrow stays a drawing.
- When it goes from an item to an empty place, the box to add opens there (`draw/drop.ts`). What is chosen is connected, and the drawn arrow leaves.
  When the box is closed without a choice, the arrow is saved as a drawing. It is not in the drawing before, so one undo is enough in both cases.
- An end of a drawn arrow can hold on to a shape, a component or a group (`from`, `to`). `src/scene/attach.ts` finds where that place is now each time
  the picture is drawn, on the canvas and in an export: nothing is saved when the target moves.
- Only the canvas zooms, never the page. On Linux, WebKitGTK zooms the page by itself: `src-tauri/src/pinch.rs` gives the pinch to the canvas.
- Undo takes back the changes of the diagram that the person made after the last drawing, then the drawing (`use-save.ts`).
- Only the canvas zooms: `src/lib/keep-app-size.ts` stops the zoom of the page.

Skill `react-flow` for its API. Its Dagre layout and its state examples do not apply here.
