# Security of Horizon

What can come from somebody else, what was tried with it, and what happened. The rules for the code are in the
[security guide](../guides/desktop/security.md). To report a problem: [SECURITY.md](../SECURITY.md).

Review of December 2026, on Linux.

## Entries

Each line has a test in the crate or folder that it names. **Corrected** means that the review found a problem.

| Entry | What was tried | Result |
| --- | --- | --- |
| SVG | scripts, events, HTML inside, links to the web and to files, entities, `use` and pattern bombs, 50,000 levels | Written again with its shapes only, or refused (`import/tests.rs`) |
| SVG | an address with a `>` before the entities | **Corrected:** it hid them. Every file that defines an entity is refused |
| SVG | markers on 100,000 points, a million letters, 400,000 attributes, 50,000 styles, endless noise, a huge matrix | **Corrected:** refused after 5 seconds, but the work went on, up to minutes and all the memory. Counted first now, and refused at once |
| PNG, JPG, WebP | a wrong type, a cut file, a place in the photo, a file of 50 KB with 268 million pixels | Only the pixels are kept. **Corrected:** at most 100 million pixels |
| `diagram.json` | damaged, too large, a newer format, unknown keys, loops of groups, 45,000 groups, 32,000 connections | Refused with a reason, and the file stays as it is (`model/file.rs`). A layout stops after 5 seconds |
| `diagram.json` | a file just under 5 MB without its spaces | **Corrected:** Horizon wrote it larger than what it reads. Refused now |
| the names of a diagram, in the table of `arch.md` | Markdown signs, HTML, a line end, the sign between two cells | Each sign is escaped, and the text stays in its cell (`document/table.rs`, `links.test.ts`) |
| `arch.md` | scripts, HTML, remote pictures, `javascript:` and `file:` links, a link whose text lies | HTML is left out, nothing is loaded, and the address is shown before it opens (`preview.test.tsx`, `document/link.rs`) |
| Linked folder | links to other files, marks of a git conflict, a change on both sides | Links are never followed, nothing is written over (`sync/tests.rs`) |
| Backup | a cut or changed file, another database, a newer version | Refused, and the data stays (`db/backup.rs`) |
| Backup | SQL that runs by itself: a view without end, a trigger | **Corrected:** a file in the Downloads folder was enough to block the list of backups. Refused now |
| Backup | a list of written images with a path outside the folder of the images | **Corrected:** a file with a known content could be deleted. Only `horizon/assets/` is touched now |
| Image | 200 shapes that go through 80 cut outs each | **Corrected**, found by random input: 5 seconds of work for 26 KB. The cut outs are counted first now |
| SVG | an arc with a radius of 50 digits | **Corrected**, found by random input: 480 bytes took all the memory. No number of a path can have more than 9 digits now |
| Backup | a table with a column of another name | **Corrected**, found by random input: it was restored, then no project could be shown. The columns must be ours now |
| Mermaid | a page with scripts in a label, `click` with a script, loops | Only the text is kept, and a loop is refused (`read-flowchart.test.ts`) |
| Mermaid | 20,000 fences without an end, 50,000 arrows | **Corrected:** the window was blocked for 8 seconds to minutes. It answers at once now |
| MCP | orders in a name, a note and a label, quotes and line ends that imitate another item | They stay quoted text on their line. The worst is a batch, and one undo takes it back (`agent/tests.rs`) |
| MCP | a picture from an agent | The same reader and limits as a file of the person |
| MCP | the path of a picture: `../`, `/etc/passwd`, a link that leads out, a secret under the name `key.svg` | Only the real path of a file inside the linked folder is read. Every refusal has the same words, so an agent does not learn which files exist or what they hold (`sync/picked.rs`) |
| MCP | a change of the document from an old text, from another project, while the person writes, or that removes most of it | Nothing is written without the hash of the text as it is now. The person who types is not interrupted, and the text before a large change is kept (`agent/writing.rs`) |
| MCP | positions, unknown fields, 501 operations, a project without its id | Refused, with what to do. No tool deletes a project, takes a path or uses the network |
| MCP | a file to export named `../x`, `/etc/x`, `C:x`, `con` or `diagram`, a link in place of `horizon/` or of the file, a file of the person with the same name | Nothing is written. The name is a list of allowed characters, the real path of `horizon/` is compared, and no link is followed (`sync/exported.rs`) |
| Clipboard | something copied that another program wrote: another format, unknown fields, an address of the web as an image, a script in an SVG, items that do not exist | Rust reads it like a file, with the limits of a diagram and the reader of the images. Nothing is pasted when one part is refused (`import/copied.rs`) |
| Socket | text that is not JSON, a million levels, a line without an end, another version, a folder open to others, a second app | An error for this message only. The folder is `0700` and the socket `0600` (`horizon-mcp/tests/link.rs`) |

Not listed here yet: the attacks tried on ZIP files (K3.6), whose tests are in `import/zip_tests.rs`.

## The app

- **Content security policy:** only our files run, and nothing comes from another address.
- **Permissions of the window:** the commands of Horizon, two for the events, and five to move the window and for its three buttons. The default set of Tauri was
  larger and is not used any more. The test `the_window_is_allowed_exactly_the_commands` holds the whole list.
- **Data:** the folder of the data is `0700` on Linux and macOS. It took the rights of the system before the review. On Windows it is in the
  profile of the person.
- **Logs:** Horizon writes no log file. Its errors on the terminal have no name, text or content of a project. They can have the path of the
  data.
- **Network:** one diagram was made by hand and one by an agent, in the built app, with the counters of the system beside it (packets,
  connections, name requests): **zero requests**, and no open socket of the network. The same counters see a request made on purpose.

## Random input

`cargo-fuzz` gives random files to the readers. FUZZ

```bash
cargo install cargo-fuzz --version 0.13.2
cargo fuzz run --sanitizer none --target x86_64-unknown-linux-gnu image crates/horizon-core/tests/fixtures/svg-attacks -- -max_total_time=600 -timeout=10
```

The others are `diagram`, `document` and `backup`. A panic of a library in an image is not a crash: the app catches it, and refuses the file.

## Dependencies

The CI job `dependencies` fails for a known problem (`pnpm audit`, `cargo audit`), and for a licence or a source that `deny.toml` does not
have (`cargo deny`). An exception goes in `deny.toml`, with its reason and the date to look at it again.

## What Horizon does not protect against

- **Another program with the same user account.** It can read the data, and talk to the socket like an agent.
- **A backup of somebody else, once restored.** It replaces everything, also the folders of the projects: Horizon can then write `arch.md` and
  `horizon/` there. Restore only a backup that you trust. What was there before is kept as a backup.
- **An agent that obeys what it reads.** The tools say that names and notes are data, but a model can still be fooled. Horizon limits what it
  can do with its tools, not what the agent does elsewhere.
- **The files you export or link.** They have the rights of any new file, and everyone who has them can read them.
- **An image that is slow in a way we do not count.** It is refused after 5 seconds, but its thread ends by itself. A process of its own
  would be needed to stop it.
