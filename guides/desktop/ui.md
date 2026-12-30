# UI

- Use shadcn/ui primitives: `pnpm dlx shadcn@4.24.1 add <component>`. Never change a generated primitive for one feature: compose
  it in the feature or in `src/components/`.
- The look is decided by D0.1 (`docs/design/`). Until it is merged, use the primitives as they come and invent no style.
- Colours, radius and fonts come from the tokens of `src/styles.css`: no hex, `rgb()` or `oklch()` in components and no `dark:`
  colour overrides (**checked**). Light and dark both work because the tokens switch.
- Fonts and pictures ship inside the app (Inter for the interface). Nothing is loaded from the internet.
- The diagram itself is not styled with Tailwind: see [canvas-and-layout](canvas-and-layout.md).
- It is a desktop app: it works from 960×600 upwards, and with the keyboard alone.
  Shortcuts use Cmd on macOS and Ctrl elsewhere.
- Use logical properties (`ps-`, `me-`, `start-`), so right-to-left works without changes.
- Every control has a name a screen reader can say, a visible focus and enough contrast. Motion respects
  `prefers-reduced-motion`.
- The webview is not the same everywhere: WebKit on macOS and Linux, Chromium on Windows. Check a new CSS or browser feature on both.

Related: [react](react.md). Skills `shadcn`, `tailwind-design-system`, `web-design-guidelines`, `accessibility`.
