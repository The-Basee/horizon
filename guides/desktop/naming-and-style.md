# Naming and style

| Thing | Rule | Example |
| --- | --- | --- |
| Every TypeScript file | kebab-case (**checked**) | `project-row.tsx` |
| Test | next to its file, `.test` (**checked**: name) | `project-row.test.tsx` |
| Web worker | `.worker.ts` | `search.worker.ts` |
| Component | PascalCase | `ProjectRow` |
| Hook file | `use-<name>` in `hooks/` (**checked**) | `use-shortcuts.ts` |
| Store file | `<name>-store.ts` in `stores/` (**checked**) | `selection-store.ts` |
| Callbacks | prop `onX`, handler `handleX` | `onOpen`, `handleOpen` |
| Booleans | `is` / `has` / `can` | `isOpen` |
| Crate | `horizon-<name>` (**checked** in `crates/`); the build tool `kit-build` is the one exception | `horizon-core` |
| Command | verb and noun, snake_case | `rename_project` |
| Rust test | what must be true | `an_empty_name_is_refused` |

- Biome and `rustfmt` decide the format. Do not argue with them.
- No default exports outside config files (**checked**). The only barrel is a feature's `index.ts` and `src/ipc/index.ts`.
- No `console`, `dbg!` or `todo!` (**checked**).
- Comments explain why. A `TODO` names its issue.
