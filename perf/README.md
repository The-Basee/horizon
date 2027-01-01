# Speed and size

`node scripts/perf.mjs` builds a release, opens it with data of its own, plays the person in its window and prints each measure beside its
limit. It fails when a limit is passed, or when a value is more than 25 % worse than the one in `baseline.json`. Keep the window in view
and do not use the computer meanwhile: a window that is covered draws fewer frames. It works on macOS and Linux.

| Option | Does |
| --- | --- |
| `--no-build` | measures what was built before |
| `--save` | writes the values in `baseline.json`, for this computer. In a commit of its own, with the reason |
| `--installer <file>` | also checks the size of an installer |
| `--memory <minutes>` | only the memory, with an agent that changes the diagram each minute. The limit is for `60`. On macOS, it is the memory that the Activity Monitor shows |
| `--slow <ms>` | waits in each measure of the window, to see that the script fails |

The reference laptop is a **MacBook Air 15" (Mac15,12), Apple M3, 16 GB, macOS 27**.

## How it measures

- Each value is the median of 5 starts of the app, each with a copy of the same data. The small change is the slowest of the 30 of
  `benchmarks/changes/`, and the median of 5 for each.
- The diagrams have 40, 100 and 500 components: `diagram.mjs` puts copies of `l5-dense` side by side.
- `page.js` runs in the page. The app only loads it in a build with the feature `perf`, which also takes its folder from the script. That
  build is in `target/perf`, and is never shipped.
- A fixed calculation runs before each start. On a day when the computer is slower, the times are made shorter by as much, and the frames
  more, before they are compared with the saved ones. Less than one frame (17 ms) is never a problem.
- In CI, the values are compared with those of CI and not with the limits: the server has no graphics card.
- The limits are in `compare.mjs`. Raising one is a decision of the team.
