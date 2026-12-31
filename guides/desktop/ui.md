# UI

- Use shadcn/ui primitives: `pnpm dlx shadcn@4.24.1 add <component>`. Never change a generated primitive for one feature: compose
  it in the feature or in `src/components/`.
- The look is the [design in Figma](https://www.figma.com/design/CmpyoBxaZn8Xus6GHENlVR/horizon?node-id=19-849). Each page issue links to its own screen. Its shared parts are in `src/components/`:
  use them, and invent no style. A state that is not drawn is shown in the pull request.
- `docs/design/tokens.json` holds the values of the design for the drawing and the layout. `src/styles.css` has the same colours.
- "Search or run" (`Cmd/Ctrl+K`) shows what each page registers with `useCommands` of `src/stores/command-store.ts`.
- Dawn (`#C8653A`) means the person, Sky (`#8E9CCB`) means the agent. Neither is decoration.
- Colours, radius and fonts come from the tokens of `src/styles.css`: no hex, `rgb()` or `oklch()` in components and no `dark:`
  colour overrides (**checked**). The design is night only; a light theme will be other values for the same tokens.
- Fonts and pictures ship inside the app (Inter for the interface, Geist Mono for commands and file names). Nothing is loaded from the internet.
- The diagram itself is not styled with Tailwind: see [canvas-and-layout](canvas-and-layout.md).
- It is a desktop app: it works from 640×480 upwards, fills a large window, and with the keyboard alone.
  Shortcuts use Cmd on macOS and Ctrl elsewhere.
- Use logical properties (`ps-`, `me-`, `start-`), so right-to-left works without changes.
- Every control has a name a screen reader can say, a visible focus and enough contrast. Motion respects
  `prefers-reduced-motion`.
- The webview is not the same everywhere: WebKit on macOS and Linux, Chromium on Windows. Check a new CSS or browser feature on both.

Related: [react](react.md). Skills `shadcn`, `tailwind-design-system`, `web-design-guidelines`, `accessibility`.
