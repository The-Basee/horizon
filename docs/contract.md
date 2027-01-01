# Contract: the diagram and its operations

The shared language of the interface, the core, the layout and the agents. The Rust types are the source:
[`model`](../crates/horizon-core/src/model/mod.rs) and [`ops`](../crates/horizon-core/src/ops/mod.rs). Generated from them by
`pnpm generate:bindings`: [`src/ipc/bindings.ts`](../src/ipc/bindings.ts) and [`diagram.schema.json`](diagram.schema.json).

A test reads every JSON example of this page, so an example that is wrong makes `pnpm check` fail.

## The diagram

One shape and one set of names everywhere: in `diagram.json`, in the interface and in the operations. A field with its default value is
left out, and an unknown field is refused.

**Diagram**

| Field | Type | Default |
| --- | --- | --- |
| `title` | text, 80 | empty |
| `subtitle` | text, 120 | none |
| `direction` | `LR` or `TB` | `LR` |
| `show_legend` | true or false | false |
| `groups`, `components`, `connections` | lists; at most 500 components | empty |

A diagram has no id and no revision here: they belong to the database, and travel beside it.

**Component**

| Field | Type | Default |
| --- | --- | --- |
| `id` | identifier | required |
| `name` | text, 80 | required |
| `subtitle` | text, 120 | none |
| `icon` | icon | none: the generic look |
| `size` | the side of its picture, 24 to 512 pixels | none: 112 |
| `group` | id of the group that holds it, in an older file | none: the top level |
| `form` | `card`, `icon` or `illustration`, in an older file. Not used any more: every component is its picture with its name under it | `card` |
| `note` | text, 500 | none |
| `pin` | `{ "x", "y" }`, whole pixels | none: the layout decides |

**Group.** Only in older files, templates and Mermaid: when the diagram is opened, each group becomes a rectangle that the person can move,
in the drawing over the diagram, and every component stays where it is. The undo history of the diagram starts again.

| Field | Type | Default |
| --- | --- | --- |
| `id` | identifier | required |
| `name` | text, 80 | required |
| `group` | id of the group that holds it | none: the top level |
| `icon` | icon | none |
| `color` | `slate`, `blue`, `green`, `amber`, `red`, `violet`, `pink` or `teal` | `slate` |
| `border` | `solid` or `dashed` | `solid` |
| `direction` | `LR` or `TB` | none: the direction of the diagram |

**Connection**

| Field | Type | Default |
| --- | --- | --- |
| `id` | identifier | required |
| `from`, `to` | id of a component or a group | required |
| `kind` | `request`, `async`, `two_way` or `relation` | `request` |
| `label` | text, 60 | none |

- **Identifier:** a UUID in its usual form of 36 characters. It never changes.
- **Icon:** `postgresql` or `aws:amazon-simple-storage-service` from the kit, `project:<uuid>` for an imported one.
- **Text:** the spaces around it are removed, and a control character or a line end becomes a space. An empty
  text is the same as none, but a name cannot be empty. The limits count visible characters: an emoji is one.
- **Groups:** a group is never inside itself, directly or not.
- **Connections:** both ends can be the same component. A group is never connected to itself or to something inside it.

## `diagram.json`

```json
{
  "format": 1,
  "title": "My project",
  "groups": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000001",
      "name": "Server",
      "color": "green"
    }
  ],
  "components": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000002",
      "name": "REST API",
      "icon": "go",
      "group": "01931b9e-7c1a-7000-8000-000000000001"
    },
    {
      "id": "01931b9e-7c1a-7000-8000-000000000003",
      "name": "PostgreSQL 16",
      "icon": "postgresql"
    }
  ],
  "connections": [
    {
      "id": "01931b9e-7c1a-7000-8000-000000000004",
      "from": "01931b9e-7c1a-7000-8000-000000000002",
      "to": "01931b9e-7c1a-7000-8000-000000000003",
      "kind": "async",
      "label": "SQL"
    }
  ]
}
```

- The same diagram always gives the same bytes: keys in the order of the tables above, lists sorted by `id`, two spaces, a final newline.
- A file with a higher `format` is refused with a message that asks to update the app. A damaged one is refused with its line, and one
  larger than 5 MB is refused before it is read.
- The JSON Schema checks the shape. It cannot count visible characters or follow groups: only the core checks these rules.

## Operations

A batch is a list of at most 500 operations, applied completely or not at all. This one uses all 14:

```json
[
  { "op": "add_group", "ref": "srv", "name": "Server", "color": "green", "border": "dashed" },
  { "op": "add_component", "ref": "api", "name": "REST API", "icon": "go", "group": "srv" },
  { "op": "add_component", "ref": "db", "name": "PostgreSQL 16", "subtitle": "Main database", "icon": "postgresql" },
  { "op": "connect", "ref": "sql", "from": "api", "to": "db", "label": "SQL" },
  { "op": "update_component", "target": "db", "patch": { "size": 200, "subtitle": null } },
  { "op": "update_group", "target": "srv", "patch": { "name": "Backend", "direction": "TB" } },
  { "op": "update_connection", "target": "sql", "patch": { "kind": "two_way" } },
  { "op": "move_to_group", "target": "api", "group": null },
  { "op": "disconnect", "target": "sql" },
  { "op": "remove_component", "target": "01931b9e-7c1a-7000-8000-000000000003" },
  { "op": "remove_group", "target": "01931b9e-7c1a-7000-8000-000000000001", "content": "with_content" },
  { "op": "set_diagram", "title": "My project", "direction": "TB", "show_legend": true },
  { "op": "pin", "target": "api", "position": { "x": 320, "y": 40 } },
  { "op": "unpin", "target": "api" },
  { "op": "relayout" }
]
```

| `op` | Fields | Notes |
| --- | --- | --- |
| `add_component` | `name`, and optional `ref`, `subtitle`, `icon`, `size`, `group`, `form`, `note` | `group` and `form` are not offered to agents |
| `update_component` | `target`, `patch`: `name`, `subtitle`, `icon`, `size`, `form`, `note` | `form` is not offered to agents |
| `remove_component` | `target` | its connections go with it |
| `add_group` | `name`, and optional `ref`, `icon`, `group`, `color`, `border`, `direction` | `group` is the group that holds the new one. None of the four group operations is offered to agents |
| `update_group` | `target`, `patch`: `name`, `icon`, `color`, `border`, `direction` | |
| `remove_group` | `target`, optional `content` | `keep_members` (default) or `with_content` |
| `move_to_group` | `target`, `group` | `group` is always written; `null` is the top level. A component that changes its group loses its pin |
| `connect` | `from`, `to`, and optional `ref`, `kind`, `label` | |
| `update_connection` | `target`, `patch`: `from`, `to`, `kind`, `label` | |
| `disconnect` | `target` | |
| `set_diagram` | optional `title`, `subtitle`, `direction`, `show_legend` | |
| `pin` | `target`, `position` | not offered to agents |
| `unpin` | `target` | not offered to agents |
| `relayout` | none | not offered to agents; changes no item: the next layout starts from nothing, and undo brings the places back |

- **Pointing to an item:** `target`, `group`, `from` and `to` are one text. A UUID is an id. Anything else is a `ref` created by an earlier
  operation of the same batch.
- **Agents** read short ids, such as `#3f9a`, and can send them in place of a UUID ([the tools](mcp.md#ids)).
- **`ref`:** `^[a-z][a-z0-9_-]{0,39}$`, not a UUID, used once in a batch, and never saved.
- **Changing:** in a `patch` and in `set_diagram`, an absent field does not change and `null` removes the value. `null` is refused where a
  value is always needed, such as a name.
- No operation takes an arrow path, and only `pin` takes a position.

## Errors

A refused batch returns all its problems:

```json
{
  "index": 3,
  "code": "UNKNOWN_ICON",
  "message": "the icon \"postgress\" does not exist",
  "suggestions": ["postgresql"]
}
```

`index` is the operation, counted from 0, or `null` when the whole batch is refused. `suggestions` is often empty.

| `code` | When | Example | Checked by |
| --- | --- | --- | --- |
| `UNKNOWN_ITEM` | no item has this id | connect to a component that was removed | applying |
| `UNKNOWN_ICON` | the kit has no such icon | `"icon": "postgress"` | applying |
| `UNKNOWN_REF` | no earlier operation created this `ref` | `"from": "REST API"` | `ops::check` |
| `DUPLICATE_REF` | a `ref` is created twice | two `"ref": "api"` | `ops::check` |
| `GROUP_CYCLE` | a group would be inside itself | move "Server" into its own child | applying |
| `INVALID_VALUE` | a value breaks a rule | a name with only spaces, a `ref` such as `"2api"` | all three |
| `TOO_LONG` | a text, a batch or a diagram is over its limit | a label of 61 characters, 501 operations | all three |
| `REVISION_CHANGED` | the diagram changed since the caller read it | an old `expected_revision` | applying |

An unknown field, an unknown `op` or a colour such as `#00ff00` is an `INVALID_VALUE` too: `ops::parse` finds it when it reads each
operation. `ops::check` comes next and needs no diagram. `ops::apply_batch`
calls it, then applies the batch.
