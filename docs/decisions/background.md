# The app in the background

**Status: chosen by YacineMK on 2026-12-30, from the results on Linux** (R-V2). macOS and Windows are still to be measured.

**The layout stays in the web view, in a window that is hidden.** `backgroundThrottling: "disabled"` is set for macOS. Plan B works, but it
is slower, so it is kept for a system that fails.

## The question

An agent can call the app while its window is hidden or the app is closed. The layout runs in the web view, and a system may pause a
hidden web view. An answer must arrive in 2 s or less after 10 minutes hidden.

## Answer times

In milliseconds, from the call to the answer. The computation in the Web Worker takes about 190 ms by itself. "First" is the first call
in the situation, "next" the slowest of the calls after it.

| Situation | Linux, X11: first / next | Linux, Wayland: first / next | macOS: first / next | macOS, throttling off: first / next | Windows |
| --- | --- | --- | --- | --- | --- |
| Visible | 247 / 195 | 219 / 196 | 203 / 203 | 211 / 183 | not measured |
| Covered | 247 / 190 | 231 / 190 | 207 / 202 | 215 / 182 | not measured |
| Minimised | 265 / 186 | not proven (1) | not proven (2) | not proven (2) | not measured |
| Hidden | 194 / 196 | 194 / 193 | 270 / 195 | 1937 / 1718 | not measured |
| **Hidden for 10 minutes** | **273 / 197** | **259 / 188** | **525 / 670** | **522 / 1586** | not measured |
| Never shown, for 10 minutes | 196 / 200 | 196 / 201 | 459 / 648 | 418 / 1522 | not measured |
| App closed, with its start (slowest of 3) | 455 | 460 | 1037 | 1098 | not measured |

(1) The calls were answered in 264 / 193 ms, but Wayland did not confirm that the window was minimised.
(2) macOS did not confirm that the window was minimised either. Default: 203 / 194. Throttling off: 209 / 1827.

- **macOS:** macOS 27.2.1, WebKit 22625.2.8.11.9, Apple M4, **on battery**, a real desktop with other apps open, `caffeinate -i`
  so that it does not sleep. One run of each, on 2026-12-31.
- **Every call answered in 2 s or less**, but after 10 minutes hidden the computation in the Web Worker takes about 500 ms instead of 190:
  macOS slows the hidden web view down without stopping it.
- **Throttling off did not help.** The Web Worker took the same time, but the answer took about 1 s more to come back while the window was
  minimised or hidden: 1.94 s at worst, close to the limit.

- **Where:** Debian 12 in a container, WebKitGTK 2.50.6, on a virtual screen: Xvfb with Openbox, and Weston without a display. The computer
  was plugged in. A real desktop, a battery and a computer that sleeps were not tested.
- **The focus:** an app started with `--background` had no visible window and no focus, on X11 and Wayland.
- The start is the one of a small page with a warm disk. The real app also opens its database.

## `backgroundThrottling: "disabled"`

Tauri documents it for macOS 14 or newer only, and wry 0.58.3 reads it only there. On Linux it changes nothing, and Linux does not need it. On
Windows it does nothing either: if Windows fails, another way is needed. On macOS 13 or older the system decides.

## Plan B: the layout inside Rust

`elk-worker.min.js`, not modified, run by QuickJS (`rquickjs` 0.15) in a small Rust program, on the 20 benchmarks from left to right:

| | Web view engine (V8 in Node 24) | QuickJS in Rust |
| --- | --- | --- |
| Boxes placed by ELK | | identical on 20 / 20 |
| Up to 15 components | 5 to 28 ms | 35 to 456 ms |
| 18 to 40 components | 23 to 313 ms | 279 to 4103 ms |
| Start of the engine | | 139 ms |
| Size added to the app | | 1.4 MB |

- **The slowest file is over the limit:** `l3-microservices-bus`, 4.1 s. This is one run of one pass of ELK; a diagram may need more.
- **Work still needed:** measuring the texts in Rust with the same fonts (the worker uses a canvas), bundling our own layout code for QuickJS,
  and tests that both ways give the same geometry.
- `deno_core` would bring V8 and its speed, but a much larger app. It was not measured. libavoid in `wasmtime` is not needed:
  [the layout engine](layout-engine.md) is ELK alone.

## For A1.1

- A client that connects and leaves early stopped the first version of the socket. One client must never stop the others.
- The app opens its socket when the page is ready. The small binary only has to try again until then.
- On macOS the background app uses `ActivationPolicy::Accessory`. It is written in the spike, but nobody has run it.

## The real app on macOS

The checks of #97, on the same Mac, on 2026-12-31. The app was `pnpm tauri build --debug`, copied into a folder whose path has a space.
The bundle had no `horizon-mcp` (`pnpm installers` puts it there since O5.1), so `target/debug/horizon-mcp` was copied beside `horizon` by hand.

| Check | Result |
| --- | --- |
| `claude mcp add horizon -- '<path with a space>'`, then `claude mcp list` | Connected, with the app closed, in 5.2 s for all the servers of the list |
| An MCP client lists the tools, app closed | 1 to 9 ms. The app is not started for it |
| The first call starts the app | `list_projects` answered in 260 ms |
| The focus | It stayed on the app in front. The app runs as `UIElement`: no Dock icon and no window on the screen |
| After 10 minutes hidden, with the client connected | `edit_diagram` 10 ms, `get_diagram` 2 ms, `search_kit` 2 ms |
| The socket | `agent/agent.sock` is `srw-------` in a `drwx------` folder, inside the user's `~/Library`. A second account was not tried |

- No tool of the agent waits for the layout yet, so the 2 s limit after 10 minutes is shown by the spike above, not by the real app.
- A debug build reads `kit/kit.db` from the source folder: run `pnpm kit:build` first, or `search_kit` answers "the icons cannot be read".

## Measure another system

From the root, with the window left alone for about 25 minutes:

```bash
cargo run --manifest-path spikes/background/Cargo.toml -- --measure
cargo run --manifest-path spikes/background/Cargo.toml -- --measure --throttling-off   # macOS only
```

It prints CSV. Add it to the table, with the versions of the system and of the web view, and whether the computer is on battery or is a virtual machine.

## Still open

If macOS or Windows fails its measure, the team decides whether plan B is used there, with its slower layouts.

- macOS passed, in one run on battery. `src-tauri/tauri.conf.json` sets `backgroundThrottling: "disabled"`, and on macOS 27 the run with it
  was the slower one when hidden. The team decides whether to keep it, after a second run on mains power.
- Windows, a clean macOS computer and a second user account are still to be checked (#97).
