# Definition of done

1. Every acceptance criterion of the issue is met and has a test that fails without the change.
2. `pnpm check` passes.
3. No rule was disabled, no test skipped, no protected file edited.
4. A screen handles loading, empty, error and success, and was looked at in light and dark.
5. Everything new works with the keyboard alone, with a visible focus.
6. It was tried in the real window (`pnpm dev`), not only in tests. A screen has a picture or a short recording in the pull request.
7. A change of the layout or the drawing was measured on `benchmarks/`, once it exists.
8. No new Tauri permission, package or crate without its reason in the pull request.
9. A change of the database has its migration. A released migration was not edited.
10. A change of the contract updates the bindings, `docs/contract.md` and the MCP server together.
11. The PRD, the guides and the README match the code.
12. The report says what was not done or not checked, and why.
