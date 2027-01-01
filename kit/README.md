# Kit

The icons Horizon ships, each with its source and its licence. `pnpm kit:build` checks them and writes two files, which are not in git:

- `kit.db`: the icons and their search index, read by the app. Same sources, same file.
- `preview.html`: every icon at 48 and 20 pixels and every illustration at 112, in both themes. Open it after a change, and
  put its picture in the pull request.

| Path | What |
| --- | --- |
| `packs/<pack>/` | `pack.json` and its SVG files |
| `packs/groups/styles.json` | the ready styles of a group: an icon, a colour and a border. The details panel reads them |
| `coverage.json` | the 200 technologies the kit should have. `pnpm kit:coverage` prints the missing ones |
| `licences.md` | what each source of icons allows |
| `build/` | the program behind `pnpm kit:build` |
| `templates/` | the diagrams a new project can start from |

## The top of `pack.json`

| Field | |
| --- | --- |
| `pack` | the name of its folder |
| `name` | its tab on the Kit page: one or two words |
| `has_trademarks` | `true` for logos: the page then says that each belongs to its owner |

## An entry of `pack.json`

```json
{
  "key": "postgresql",
  "name": "PostgreSQL",
  "aliases": ["postgres", "pg", "psql"],
  "category": "database",
  "light": "postgresql.svg",
  "source": "npm:simple-icons@16.42.0#postgresql",
  "licence": "CC0-1.0",
  "terms_url": "https://www.postgresql.org/about/policies/trademarks/"
}
```

| Field | |
| --- | --- |
| `key` | small letters, numbers and dashes, with an optional source before it: `aws:amazon-s3` |
| `aliases` | the other names people type. Two entries may share one: the build only warns |
| `light`, `dark` | the SVG for each theme. Without `dark`, `light` is used in both |
| `source`, `licence` | required: the build fails without them |
| `terms_url` | the rules of the owner of the logo, if there are any |
| `renamed_from` | the keys the entry had before |
| `background` | only when the calculated one is wrong: `none`, `light` or `dark` |

## Rules

- **A key is never removed or used again**: old diagrams have it. To rename an entry, change `key` and add the old one to `renamed_from`.
- **A logo is never changed**: its own shape and its own colour. `dark` is for a version its owner publishes.
- An icon under a contrast of 2 to 1 on a dark card, `dark` file included, gets `background: "light"`: it is shown on a light square in the dark
  theme. A logo made only of white gets `"dark"`, for the light theme.
- A picture that uses `var-ink`, `var-accent` and `var-surface` as colours follows the theme: one file, without `dark`. The build writes the
  colours of the design in their place.
- The build scales what is visible to 56 in a box of 64. The margins of the file do not matter.
- An SVG holds only its own shapes. A link to anything else, even an embedded picture, stops the build.
- Text becomes shapes. Its font must be in the folder of the pack, as a `.ttf` or `.otf` file.

## Being found

People find an icon by its key, its name and its aliases; case, accents, spaces and symbols do not count, and small typing errors are
accepted. What people type and what must come first is in [searches.txt](../crates/horizon-core/src/kit/searches.txt): add a line with a new
icon.

## The icons of the clouds

They are in no pack: see [licences.md](licences.md). A person downloads the official ZIP and imports it on the Kit page. `clouds/` has one file
of rules for each cloud:

| Field | |
| --- | --- |
| `packs` | the ZIP files that are known. `take` finds the icons: `*` is any text inside one part of the path, and `category` and `name` say which `*` holds them, from 0 |
| `names` | names that the files do not write well |
| `aliases` | the short names people type, by the name of the icon |

The names of the files change between versions. Put the new list in `crates/horizon-core/tests/fixtures/clouds/`, and never the icons.

## Where the first packs come from

- `generic`: `user`, `users`, `service`, `database`, `cache`, `queue`, `topic`, `file`, `browser` and `mobile-app` are from the Excalidraw
  libraries [Software Architecture and Stick Figures](https://libraries.excalidraw.com) of Youri Tjang, MIT
  ([licence](packs/generic/LICENSE-excalidraw.txt)), drawn with [Rough.js](https://roughjs.com) as Excalidraw does. The `-dark` files have the
  colours of its dark theme. `server`, `scheduler`, `ai-model` and `api` are from [Lucide](https://lucide.dev), with the line of 1.75 of the
  design ([licence](packs/generic/LICENSE-lucide.txt)). The others are drawn for Horizon in the same style: a page of 24, a line of 1.75,
  round ends. What replaced an icon of Lucide has its key in `renamed_from`.
- `interface`: all of Lucide except the icons it will remove and the ones that `generic` replaces, made by `pnpm kit:import:interface` at the version of `lucide-react` in
  `package.json`. The names it had before, its tags and its categories are words of the search, not names: an agent that writes "storage" does
  not get one of these icons.
- `illustrations`: 30 drawings made for Horizon: people, devices, buildings and places. A page of 160 by 120, a line of 2.5 with round ends, a
  pale circle behind, the ground from 12 to 148 at 107, one grey accent, and people without a face. The ground gives them all the same scale. They
  are drawn because no open source had one family with all of these: [Open Peeps](https://www.openpeeps.com) (CC0) has only people, and
  [OpenMoji](https://openmoji.org/faq/) (CC BY-SA 4.0) has the look of emoji and asks to share changes under the same terms. A new
  component with one of them has the form `illustration`.
- `tech`: made by `pnpm kit:import` from `coverage.json` and two npm packages with a fixed version: [Simple Icons](https://simpleicons.org),
  then [gilbarbara/logos](https://github.com/gilbarbara/logos) for the few it does not have. What is written by hand in `pack.json` is kept:
  `dark`, `background`, `terms_url`, `renamed_from`. Each name and logo belongs to its owner. The white versions are
  those of [GitHub](https://brand.github.com/foundations/logo) and [Next.js](https://vercel.com/geist/brands).
