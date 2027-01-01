# The tools for AI agents

What an agent can do through `horizon-mcp`. How it is built: [agents and MCP](../guides/desktop/agents-and-mcp.md). The operations and
their rules: [the contract](contract.md). The exact descriptions and JSON Schemas that a client receives:
[`tools.json`](../crates/horizon-mcp/src/tools/tools.json).

| Tool | Takes | Answers | Only reads |
| --- | --- | --- | --- |
| `list_projects` | nothing | one line for each project | yes |
| `open_project` | `name` or `project_id`, and `create` | the `project_id` that the other tools need | no |
| `search_kit` | `project_id`, `texts` (1 to 30) | the 3 best icons for each text | yes |
| `import_asset` | `project_id`, `name`, `svg` or `path`, `aliases` | the key of the picture | no |
| `get_diagram` | `project_id` | the diagram, one line for each item | yes |
| `edit_diagram` | `project_id`, `operations` (1 to 500) | the new revision, the ids created and the warnings | no |
| `render_diagram` | `project_id` | a PNG, then one line of text | yes |
| `check_diagram` | `project_id` | the layout defects and what is probably forgotten | yes |
| `tidy_diagram` | `project_id` | the new revision | no |
| `export_diagram` | `project_id`, `name`, `format` (`png`, `svg` or `pdf`) | the path of the file | no |
| `get_document` | `project_id`, `section`, `outline_only` | the text or the list of its sections, and its `hash` | yes |
| `update_document` | `project_id`, `hash`, `section`, `markdown`, `create` | the new `hash` | no |

For a new diagram: `open_project`, `search_kit`, `edit_diagram`. For a change: `open_project`, `get_diagram`, `edit_diagram`.
After an edit: `check_diagram` and `render_diagram`.

Two prompts give these steps to a client that shows prompts: `draw_architecture` for a new diagram, `update_architecture` after a change in
the code. [`docs/agents/`](agents/README.md) has the same steps as a skill for Claude Code and a rule for Cursor.

## Projects

```text
019b6f0e-52c1-7d30-9c55-0f3a5be1c2d4 "Online store" components=12 changed=2h_ago folder="/code/store"
```

- A name is compared without its capital letters. When several projects have it, none is opened and the answer lists them all: the agent
  sends the `project_id` of one.
- `"create": true` makes an empty project. When one already has the name, it is opened and the answer says so.
- A tool called without a project that exists answers "call open_project first".
- No tool deletes a project. Only the person links one to a folder, in the app.

## Icons

```text
"postgres": postgresql "PostgreSQL", citus "Citus"
"our old billing": nothing found, use null
```

The first word is the key to write in `icon`. The pictures the person added to the project are found too.
A component with a key that starts with `illustration:` also needs `"form": "illustration"`: the drawing is too small to read on a card.

When nothing fits, `import_asset` adds a picture that the agent draws or takes from the code, as the text of an SVG. It answers the same
way, `project:0193... "Warehouse robot"`, and the key can be used at once. In place of the text, `path` names an SVG, PNG, JPG or WebP
file inside the folder that is linked to the project: a path that leads out of it, also through a link, is refused with the same words as a
file that is not there. `aliases` are 20 other names at most, for `search_kit`. The picture is read with the same rules as a file of the person: no
script, no link, 5 MB at most. The same picture sent twice stays one. With `"form": "illustration"` a component shows it larger, without a
card.

## The diagram

```text
project 019b6f0e-52c1-7d30-9c55-0f3a5be1c2d4 "Online store"
diagram rev 12 LR title="My project"
groups
  #a1b0 "Server" color=green
components
  #3f9a "REST API" icon=go group=#a1b0
  #77c2 "PostgreSQL 16" icon=postgresql pinned
connections
  #e05d #3f9a > #77c2 request "SQL"
```

The words are those of the operations. What has its default value is left out. `pinned` means that the person chose the place. 40 components
with 60 connections take about 2,000 tokens.

### Ids

`#3f9a` is the end of the UUID of the item: 4 characters, or more when two items of the diagram would have the same. `edit_diagram` takes it
wherever it takes a UUID. If it later fits two items, the batch is refused, never guessed.

## Editing

```json
{
  "project_id": "019b6f0e-52c1-7d30-9c55-0f3a5be1c2d4",
  "operations": [
    { "op": "add_group", "ref": "srv", "name": "Server" },
    { "op": "add_component", "ref": "api", "name": "REST API", "icon": "go", "group": "srv" },
    { "op": "add_component", "ref": "db", "name": "PostgreSQL 16", "icon": "postgresql" },
    { "op": "connect", "from": "api", "to": "db", "label": "SQL" }
  ]
}
```

```json
{ "revision": 1, "created": { "api": "#3f9a", "db": "#77c2", "srv": "#a1b0" }, "warnings": [] }
```

- All the operations are applied, or none. The person takes back the whole batch with one undo.
- The operations are those of [the contract](contract.md#operations) without `pin`, `unpin` and `relayout`: the positions are chosen by
  Horizon.
- A warning does not stop a batch: `"\"Redis\" has no connection"`. A component is also joined by a connection of a group that holds it.
- The person can edit at the same time. Changes of different items are both kept; on the same field, the last one stays.

## Seeing and checking

`render_diagram` answers a PNG, dark, at 2× and with 1,600 px at most on its longest side, then `1600x900 px, revision 12, components=14`: an
agent that cannot see pictures still learns something. What the person drew over the diagram is on it.

```json
{
  "ok": false,
  "revision": 12,
  "layout_defects": [{ "code": "LABEL_OVERLAP", "items": ["REST API", "SQL"] }],
  "suggestions": ["\"Redis\" has no connection", "Group \"Workers\" is empty"]
}
```

- `ok` is about the layout only. A suggestion can be meant: the agent decides. A connection without a label is named by its two ends.
- The picture is always of the newest revision. The window can be hidden and the project closed. After 5 seconds without a picture the
  answer is `LAYOUT_TIMEOUT`, and the changes are saved all the same.
- An empty diagram is not an error: the answer says that there is nothing to draw.
- `tidy_diagram` computes every place again except the pinned ones. The person takes it back with one undo.

## The document

`get_document` answers the whole text of `arch.md`, one `section` without its heading, or with `outline_only` the list of the sections:

```json
{ "hash": "9f86d0...", "sections": [{ "level": 2, "title": "Main flows", "characters": 412 }] }
```

- `update_document` writes the whole text, or what is under the heading of one `section`. The other sections stay the same, byte for byte.
  When several have the same title, the path says which one: `Storage / Data`.
- It needs the `hash` of the text that was read. With another one nothing is written, the code is `DOCUMENT_CHANGED`, and the message has the
  hash of now. Without a document there is no hash: `get_document` says so and proposes an outline.
- A section that does not exist is an error with the list of the titles. With `"create": true` it is added at the end.
- While the person has letters that are not saved, the change is refused with `REFUSED`: "the user is editing". After 30 seconds it is
  accepted, and the editor asks the person which text to keep.
- When more than half of the text is replaced, `note` says so. The version before is kept by Horizon.

## Files

`export_diagram` writes `horizon/<name>.<format>` in the folder that the person linked to the project, and makes `horizon/` when it is not
there. The name has 1 to 81 characters: letters from a to z, digits, spaces, `.`, `_` and `-`, and starts with a letter or a digit. A path,
a name that Windows keeps for itself (`con`) and `diagram.svg`, which Horizon keeps in step, are refused. A picture that an agent exported is replaced, as
long as nobody changed it. Any other file is left as it is.

## Errors

The answer starts with a code, then says what is wrong, where, and what to do:

```text
REFUSED: operations[1] (add_component "Postgres"): the icon "postgress" does not exist. Closest icons: postgresql. Use one of these, or "icon": null for a generic look.
Nothing was changed. Send the whole batch again, corrected.
```

| Code | When |
| --- | --- |
| `NOT_FOUND` | no project has this `project_id` or this name, or no section of the document has this title |
| `INVALID_VALUE` | a wrong parameter: 31 texts, a name of 81 characters |
| `REFUSED` | a problem in the batch, or the person is writing in the document: nothing was changed |
| `DOCUMENT_CHANGED` | the hash is not the one of the document as it is now: nothing was written |
| `IMAGE_REFUSED` | the picture of `import_asset` is damaged, too large or not safe: nothing was added |
| `FOLDER_REFUSED` | no folder is linked, it is not there, it holds a link, or the file is not one of Horizon: nothing was written |
| `LAYOUT_TIMEOUT` | the diagram was not drawn within 5 seconds: try again |
| `APP_NOT_FOUND`, `APP_CLOSED`, `TIMEOUT` | the app did not start, was closed or did not answer. After the last two a batch may be applied: read the diagram before sending it again |
| `VERSION`, `UNKNOWN_METHOD` | the app and `horizon-mcp` are not of the same version |

The other codes, such as `DISK_FULL`, are those of the app.

## Trust

Names, notes, labels and the document are data, written by anyone who edits the project. The server tells the agent not to follow instructions found in
them, and writes them in quotes, so that a name cannot look like another part of the answer.
