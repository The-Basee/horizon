# TypeScript

- Strict mode; no `any`, no `!` (**checked**), no `@ts-ignore`. `import type` for types (**checked**).
- Types that come from Rust are imported from `@/ipc`. Never write one a second time.
- Data from outside (a dropped file, the clipboard) is `unknown`. The core validates it; the interface passes it on.
- Variants are discriminated unions; no TypeScript `enum`. Derive unions from `as const` arrays.

```ts
export type SaveState = { kind: 'saved' } | { kind: 'saving' } | { kind: 'failed'; message: string }

export function saveLabel(state: SaveState): string {
  switch (state.kind) {
    case 'saved':
      return 'Saved'
    case 'saving':
      return 'Saving'
    case 'failed':
      return state.message
    default:
      return state satisfies never
  }
}
```

| Instead of | Write |
| --- | --- |
| `value as Project` | a type guard, or a typed command |
| `project!.id` | handle the missing case |
| several booleans for one state | one discriminated union |
| `fn(a, b, c, d)` | `fn({ a, b, c, d })` past three parameters |
| `delay: number` | `delayMs: number` (units in the name) |

- A file stays readable: split it past roughly 200 lines.

Related: [naming-and-style](naming-and-style.md). Skill `typescript-advanced-types`.
