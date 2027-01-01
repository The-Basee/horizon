# Accessibility

How each screen is checked, and what is known to be missing. Horizon has a dark look only.

| Check | Rule | How |
|---|---|---|
| Names, roles, order, languages | No problem found by axe on each screen | `pnpm test:a11y`, and in CI with the other tests |
| Dialogs | The focus goes in, stays in, and goes back to where it was. Esc closes | `dialog_focus_returns`. The shared `DialogContent` does it, also for a dialog without a button of its own |
| Contrast and size of targets | 4.5:1 for text, 3:1 for controls, 24 × 24 px | axe in a real browser, because jsdom draws nothing. By hand, when colours or sizes change |
| Small and large text | Nothing is cut at 480 × 480, which is a window of 960 × 960 with text at 200 % | Pictures at six sizes, by hand |
| Movement | With "reduce motion", nothing moves | One rule in `src/styles.css`, and `prefersReducedMotion` for the canvas |
| Messages | Said once, without taking the focus | `role="status"` elements that are always on the page |

Screens of the axe check: Home, Kit, trash, agents, canvas, both, document, add, details, the diagram as text, export, Mermaid import,
backups, shortcuts, About.

## Only with the keyboard

Flow 1 of PRD V0: `Ctrl+K`, "New project", the name, `Enter`. `A`, a name, `Enter` for each component. `R`, then `Enter` on one component
and on another for an arrow. `Ctrl+Shift+C` copies the picture. `?` shows every shortcut.

## The diagram for a screen reader

A canvas cannot be read line by line. The first control of the canvas is "Read the diagram as text", seen only when the keyboard is on it.
It opens a list with the groups nested: "REST API, Go, in Server. Connects to PostgreSQL, SQL." The line that has the focus is selected on
the canvas, so the details panel is about it. `Esc` closes the list.

## Results on 2027-01-01

axe 4.14 in Chromium, on Home, Kit, clouds, agents, trash, canvas, export, both and document, at 1280 × 800: one problem, the text to copy
on the page of the agents could not be reached with the keyboard. Corrected.

## Not done

- **VoiceOver and NVDA.** Nobody has listened to the app with them yet.
- **A larger text of its own.** The app has no setting for it, and the zoom of the page is off on purpose: only the canvas zooms. It follows
  the scale of the system.
- **Drawing with the keyboard.** A shape, a line by hand, and their size need a pointer. Components, arrows and texts do not.
