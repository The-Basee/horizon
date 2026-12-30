# Interface features

Create a feature with `pnpm new:feature <kebab-name>`.

```text
src/features/projects/
├── index.ts               what the rest of the app may use (**checked**)
├── projects.tsx           the view
├── projects.test.tsx      next to what it tests
├── hooks/use-*.ts         when needed
├── stores/*-store.ts      when needed
└── lib/*.ts               pure functions, when needed
```

## Rules

- A feature imports from `@/scene`, `@/layout`, `@/ipc`, `@/components`, `@/lib` and `@/stores`. It never imports another feature
  (**checked**), and shared folders never import a feature (**checked**).
- The features are `home`, `editor`, `kit`, `document`, `export`, `agents`, `import-mermaid` and `settings`. `src/app.tsx` puts them together, and `editor`
  assembles the ones shown inside it: it is the only feature that may import others (`ASSEMBLERS` in `scripts/check-architecture.mjs`).
- Others import `@/features/<name>`, never a file inside it (**checked**).
- One feature is one area of the product. Two features that need each other are one feature, or share a part that moves out.

## State

| State | Place |
| --- | --- |
| Data the core owns | the core. The interface keeps a copy only to draw it, and reloads it when an event says it changed |
| Used by one component | `useState` |
| Used across a feature | a Zustand store in its `stores/` |
| The open diagram | `src/stores/diagram-store.ts`, read again when `diagram-changed` arrives |
| The linked folder of the open project | `src/stores/folder-store.ts`, read again when `folder-changed` arrives |
| Can be computed | computed while rendering |

Related: [react](react.md), [commands-and-ipc](commands-and-ipc.md).
