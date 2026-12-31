-- A change can also come from the linked folder. SQLite cannot change a rule of a column, so the table is copied.
CREATE TABLE new_batches (
  id TEXT PRIMARY KEY,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  actor TEXT NOT NULL CHECK (actor IN ('user', 'file') OR actor LIKE 'agent:_%'),
  forward TEXT NOT NULL,
  inverse TEXT NOT NULL,
  undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1)),
  created_at INTEGER NOT NULL
) STRICT;
INSERT INTO new_batches SELECT id, diagram_id, revision, actor, forward, inverse, undone, created_at FROM batches;
DROP TABLE batches;
ALTER TABLE new_batches RENAME TO batches;
CREATE INDEX batches_diagram ON batches (diagram_id, revision);
