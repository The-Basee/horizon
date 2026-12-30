-- Everything a person makes with Horizon. Dates are milliseconds since 1970, in UTC. Ids are UUIDv7 text.
-- `asset_id` is a key of the kit or `project:<uuid>`: the kit is another file, so it has no foreign key.

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 320),
  folder_path TEXT UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_opened_at INTEGER,
  deleted_at INTEGER
) STRICT;

CREATE TABLE diagrams (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT,
  direction TEXT NOT NULL DEFAULT 'LR' CHECK (direction IN ('LR', 'TB')),
  show_legend INTEGER NOT NULL DEFAULT 0 CHECK (show_legend IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX diagrams_project ON diagrams (project_id);

-- A connection joins components and groups alike: one foreign key covers both.
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('component', 'group'))
) STRICT;
CREATE INDEX items_diagram ON items (diagram_id);

CREATE TABLE groups (
  id TEXT PRIMARY KEY REFERENCES items ON DELETE CASCADE,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  parent_id TEXT REFERENCES groups ON DELETE SET NULL,
  name TEXT NOT NULL,
  asset_id TEXT,
  color TEXT NOT NULL DEFAULT 'slate'
    CHECK (color IN ('slate', 'blue', 'green', 'amber', 'red', 'violet', 'pink', 'teal')),
  border TEXT NOT NULL DEFAULT 'solid' CHECK (border IN ('solid', 'dashed')),
  direction TEXT CHECK (direction IN ('LR', 'TB'))
) STRICT;
CREATE INDEX groups_diagram ON groups (diagram_id);
CREATE INDEX groups_parent ON groups (parent_id);

CREATE TABLE components (
  id TEXT PRIMARY KEY REFERENCES items ON DELETE CASCADE,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  group_id TEXT REFERENCES groups ON DELETE SET NULL,
  name TEXT NOT NULL,
  subtitle TEXT,
  asset_id TEXT,
  form TEXT NOT NULL DEFAULT 'card' CHECK (form IN ('card', 'icon', 'illustration')),
  note TEXT,
  pinned_x INTEGER,
  pinned_y INTEGER,
  CHECK ((pinned_x IS NULL) = (pinned_y IS NULL))
) STRICT;
CREATE INDEX components_diagram ON components (diagram_id);
CREATE INDEX components_group ON components (group_id);

CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES items ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES items ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'request' CHECK (kind IN ('request', 'async', 'two_way', 'relation')),
  label TEXT
) STRICT;
CREATE INDEX connections_diagram ON connections (diagram_id);
CREATE INDEX connections_source ON connections (source_id);
CREATE INDEX connections_target ON connections (target_id);

-- Computed from the diagram: can be deleted at any time.
CREATE TABLE layouts (
  diagram_id TEXT PRIMARY KEY REFERENCES diagrams ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  geometry TEXT NOT NULL
) STRICT;

CREATE TABLE batches (
  id TEXT PRIMARY KEY,
  diagram_id TEXT NOT NULL REFERENCES diagrams ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  actor TEXT NOT NULL CHECK (actor = 'user' OR actor LIKE 'agent:_%'),
  forward TEXT NOT NULL,
  inverse TEXT NOT NULL,
  undone INTEGER NOT NULL DEFAULT 0 CHECK (undone IN (0, 1)),
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX batches_diagram ON batches (diagram_id, revision);

CREATE TABLE documents (
  project_id TEXT PRIMARY KEY REFERENCES projects ON DELETE CASCADE,
  markdown TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE document_versions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  markdown TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX document_versions_project ON document_versions (project_id, created_at);

CREATE TABLE synced_files (
  project_id TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  path TEXT NOT NULL,
  synced_hash TEXT NOT NULL,
  state TEXT NOT NULL,
  PRIMARY KEY (project_id, path)
) STRICT;

CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL,
  data_light BLOB NOT NULL,
  data_dark BLOB,
  source TEXT,
  licence TEXT,
  sha256 TEXT NOT NULL
) STRICT;
CREATE INDEX assets_project ON assets (project_id);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
