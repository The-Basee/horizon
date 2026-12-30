# Database

SQLite through `rusqlite` with `bundled`, in `crates/horizon-core/src/db/`. Issue C1.1 creates it; until then there is no database.

- Only the app opens `horizon.db`. One connection writes, behind a mutex. Tables: [PRD V0 §8](../../PRD-V0.md#8-data-model).
- At opening: WAL, `synchronous=FULL`, foreign keys on, a busy timeout.
- **Migrations** are numbered files in `crates/horizon-core/migrations/`. A released file is never edited: add one. Each runs in a
  transaction. The file is copied before an upgrade, so a failure loses nothing.
- A database from a newer version of the app is refused with a clear message.
- Tables are `STRICT`, with foreign keys and an index on each, `NOT NULL` by default and `CHECK` for closed lists.
- Values are always parameters. A query is never built by joining text.

```rust
let mut statement = connection.prepare_cached("SELECT id, name FROM projects WHERE id = ?1")?;
let project = statement.query_row([id], Project::from_row).optional()?;
```

- A batch is one transaction: the change, its reverse for undo, and the new revision.
- The built-in kit is a second file, `kit.db`, opened read-only. Kit search uses its full-text index.
- Tests use a real file in a temporary folder, not a fake database.

| Situation | Do |
| --- | --- |
| Reading a list | name the columns; no `SELECT *` |
| Same query in a loop | one query with a join, or `prepare_cached` |
| A slow query | `EXPLAIN QUERY PLAN`, then an index, with the numbers before and after |

Related: [rust](rust.md), [testing](testing.md).
