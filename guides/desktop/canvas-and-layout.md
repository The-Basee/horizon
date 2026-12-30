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
- Colours are final values from `src/scene/theme.ts`, chosen by theme. This is the one place with colour values: CSS variables do not
  exist in the exported file.
- One `<text>` for each line, at the place given by the geometry. Fonts: Inter and Noto Sans Arabic, shipped with the app.
- Icons are `<image>` with a data URI, so an icon can never run code. Arrow heads are paths, not `<marker>`.
- Ids inside the SVG start with a prefix given by the caller, so that two pictures on a page do not mix.

## `src/layout/`: computed, in a worker

- Runs in a Web Worker, never in the interface thread, and in Node for the tests.
- Same input, same output: items sorted by id, fixed seed, no clock, no randomness.
- Every result carries its revision. A result for an old revision is thrown away.
- A failure or a timeout keeps the previous geometry and is shown. Never an empty canvas.
- A change here is measured on the 20 diagrams of `benchmarks/` before and after. Zero defects is the target
  ([domain-rules](../general/domain-rules.md#layout)).
- The engines (`elkjs`, `libavoid-js`) are used unmodified, as separate files: their licences ask for it. **L0.3 confirms them; until
  then nothing else depends on them.**

## React Flow

- Import `@xyflow/react/style.css`. Our node and edge types draw `src/scene/`, and are declared outside components.
- Positions come from the geometry through one pure function. A drag ends in a `pin` operation, not in local state.
- Groups are flat nodes behind the others: positions are already absolute, so `parentId` is not used.
- React Flow does not add, delete or connect by itself. Each of these is a batch.

Skill `react-flow` for its API. Its Dagre layout and its state examples do not apply here.
