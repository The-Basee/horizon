# The tools for AI agents

What an agent can do through `horizon-mcp`. How it is built: [agents and MCP](../guides/desktop/agents-and-mcp.md). The operations and
their rules: [the contract](contract.md). The exact descriptions and JSON Schemas that a client receives:
[`tools.json`](../crates/horizon-mcp/src/tools/tools.json).

| Tool | Takes | Answers | Only reads |
| --- | --- | --- | --- |
| `list_projects` | nothing | one line for each project | yes |
| `open_project` | `name` or `project_id`, and `create` | the `project_id` that the other tools need | no |
| `search_kit` | `project_id`, `texts` (1 to 30) | the 3 best icons for each text | yes |
| `import_asset` | `project_id`, `name`, `svg` | the key of the picture | no |
| `get_diagram` | `project_id` | the diagram, one line for each item | yes |
| `edit_diagram` | `project_id`, `operations` (1 to 500) | the new revision, the ids created and the warnings | no |

For a new diagram: `open_project`, `search_kit`, `edit_diagram`. For a change: `open_project`, `get_diagram`, `edit_diagram`.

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

When nothing fits, `import_asset` adds a picture that the agent draws or takes from the code, as the text of an SVG. It answers the same
way, `project:0193... "Warehouse robot"`, and the key can be used at once. The picture is read with the same rules as a file of the person: no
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

## Errors

The answer starts with a code, then says what is wrong, where, and what to do:

```text
REFUSED: operations[1] (add_component "Postgres"): the icon "postgress" does not exist. Closest icons: postgresql. Use one of these, or "icon": null for a generic look.
Nothing was changed. Send the whole batch again, corrected.
```

| Code | When |
| --- | --- |
| `NOT_FOUND` | no project has this `project_id` or this name |
| `INVALID_VALUE` | a wrong parameter: 31 texts, a name of 81 characters |
| `REFUSED` | a problem in the batch: nothing was changed |
| `IMAGE_REFUSED` | the picture of `import_asset` is damaged, too large or not safe: nothing was added |
| `APP_NOT_FOUND`, `APP_CLOSED`, `TIMEOUT` | the app did not start, was closed or did not answer. After the last two a batch may be applied: read the diagram before sending it again |
| `VERSION`, `UNKNOWN_METHOD` | the app and `horizon-mcp` are not of the same version |

The other codes, such as `DISK_FULL`, are those of the app.

## Trust

Names, notes and labels are data, written by anyone who edits the project. The server tells the agent not to follow instructions found in
them, and writes them in quotes, so that a name cannot look like another part of the answer.
