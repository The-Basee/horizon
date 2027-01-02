# Testing

| Kind | Tool | Where | Covers |
| --- | --- | --- | --- |
| rule | `cargo test` | `mod tests` in the same file | one rule and its limits |
| crate from outside | `cargo test` | `crates/<crate>/tests/` | the public functions, a program's arguments |
| interface | Vitest and Testing Library | next to the file | what the person sees and does |
| layout | Vitest | `src/layout/` with `benchmarks/` | the five layout rules on 20 diagrams, from L0.2 |
| real app | WebdriverIO | `e2e/` | the main flows on three systems, from O5.2 |
| bindings | `cargo test` | `src-tauri/src/lib.rs` | the generated TypeScript is up to date |

`pnpm test` runs all of them. `cargo test -p horizon-core <name>` and `pnpm vitest <file>` run a part.

```rust
#[test]
fn an_empty_name_is_refused() {
    let mut store = store_with(project("a"));

    let result = rename(&mut store, id("a"), "  ");

    assert!(matches!(result, Err(RenameError::Empty)));
}
```

```tsx
it('shows the new name', async () => {
  mockIPC((command) => (command === 'rename_project' ? { id: 'a', name: 'New' } : undefined))
  render(<ProjectName id="a" name="Old" />)

  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'New{Enter}')

  expect(await screen.findByText('New')).toBeInTheDocument()
})
```

## The real app

`pnpm e2e:build`, then `pnpm e2e` (on a server, inside `xvfb-run`). Five scenarios run at the same time, each with its own data: by hand to a PNG, an
agent, a linked folder with a conflict, an import, and a stop by force.

- This build has the feature `e2e`, which listens to `HORIZON_DATA_DIR`. It is never shipped.
- A failure leaves its picture and its log in `e2e/results/`, and CI keeps them.
- On a Mac, stay on the desktop where the windows open until the end: macOS stops a page that is not on the screen, and the test fails.
- `E2E_UPDATE=1 pnpm e2e` writes the reference pictures again. Look at them before you commit.
- `pnpm readme:film` uses the same build to make the animation and the diagram of the README again. It needs ffmpeg.
- Find things by what a person reads (`e2e/lib/hands.ts`), and wait for a state, never for a time.

## Rules

- Fake the border with `mockIPC` from `@tauri-apps/api/mocks`, never a module of `src/ipc`.
- Query by role and name; drive with `userEvent`. No test ids when a role works, no large snapshots.
- A database test uses a real file in `tempfile::tempdir()`.
- No sleeps, no network, no real clock.
- One behaviour per test, and the test fails without the change it proves. A bug fix starts with the test that shows the bug.

Skills `rust-testing`, `vitest`, `tdd`.
